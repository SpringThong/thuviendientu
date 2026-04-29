import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Search, ChevronLeft, Cpu, Lightbulb, Zap, Info, ShieldAlert, Image as ImageIcon, Camera, LayoutGrid, X, Activity, BookOpen, PenTool, CheckCircle2, AlertTriangle, Loader2, ImagePlus, Upload, CircuitBoard, Key, MessageSquare, Send, ThumbsUp, ThumbsDown, Edit2, LogIn, LogOut } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';
import { auth, signInWithGoogle, signOut as fbSignOut, db } from './firebase';
import { collection, query, where, getDocs, setDoc, doc, updateDoc, serverTimestamp, orderBy, limit, getDoc } from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';

declare global {
  interface Window {
    aistudio?: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

// ==========================================
// 1. CƠ SỞ DỮ LIỆU (Mock Data)
// ==========================================

import { CircuitData, ComponentData, TheoryData } from './types';
import { DATABASE } from './data';

// Helper function to ensure SVG has viewBox and scales properly
const processSVG = (svgString?: string): string => {
  if (!svgString) return "";
  let processed = svgString;
  
  // If no viewBox is found but width and height exist, try to build a viewBox
  if (!/viewBox/i.test(processed)) {
    const widthMatch = processed.match(/width=(?:"|')(\d+)(px)?(?:"|')/i);
    const heightMatch = processed.match(/height=(?:"|')(\d+)(px)?(?:"|')/i);
    
    if (widthMatch && heightMatch) {
      processed = processed.replace(/<svg(?:[^>]*?)\s/i, `$& viewBox="0 0 ${widthMatch[1]} ${heightMatch[1]}" `);
    }
  }

  // Remove explicit width and height from the root svg element so it fills its container
  processed = processed.replace(/(<svg[^>]*?)\s+width=(?:"|')[^"']+(?:"|')/ig, '$1');
  processed = processed.replace(/(<svg[^>]*?)\s+height=(?:"|')[^"']+(?:"|')/ig, '$1');

  // Add generic styles and overflow visible for fallback
  processed = processed.replace(/<svg(?:[^>]*?)\s/i, '$& style="width: 100%; height: 100%; overflow: visible;" ');
  
  return processed;
};

// ==========================================
// 2. GIAO DIỆN (UI/UX) VÀ LOGIC
// ==========================================

const generateWithRetry = async (ai: GoogleGenAI, config: any, retries = 3) => {
  for (let i = 0; i < retries; i++) {
    try {
      return await ai.models.generateContent(config);
    } catch (error: any) {
      const errStr = String(error?.message || error) + JSON.stringify(error);
      if (errStr.includes("high demand") || errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED")) {
        if (errStr.includes("exceeded your current quota")) {
          throw error;
        }
        if (i < retries - 1) {
          console.warn(`[Gemini API] Lỗi 429 / High Demand. Đang thử lại lần ${i + 1}/${retries} sau ${Math.pow(2, i)}s...`);
          await new Promise(res => setTimeout(res, Math.pow(2, i) * 1000));
          continue;
        }
      }
      throw error;
    }
  }
};

type ChatMessage = {
  id?: string;
  role: "user" | "model";
  text: string;
  rating?: number;
  isPlaybook?: boolean;
  isFromCache?: boolean;
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsub();
  }, []);

  // --- Các State của ứng dụng ---
  const [appMode, setAppMode] = useState<"welcome" | "circuit" | "theory" | "chat">("welcome");
  
  // States cho Mode Chat AI
  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    { role: "model", text: "Xin chào! Mình là trợ lý AI. Bạn có câu hỏi gì cần giải đáp không?" }
  ]);
  const [isChatting, setIsChatting] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  
  // States cho Mode Mạch
  const [database, setDatabase] = useState<CircuitData[]>(DATABASE);
  const [searchQuery, setSearchQuery] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedCircuit, setSelectedCircuit] = useState<CircuitData | null>(null);
  const [selectedComponent, setSelectedComponent] = useState<ComponentData | null>(null);
  const [schematicTab, setSchematicTab] = useState<"easy" | "medium" | "hard">("easy");
  const [detailTab, setDetailTab] = useState<"info" | "pcb" | "test">("info");
  const [showSchematicDetail, setShowSchematicDetail] = useState(false);

  // States cho Mode Lý Thuyết
  const [theorySearch, setTheorySearch] = useState("");
  const [theoryData, setTheoryData] = useState<TheoryData | null>(null);
  const [isGeneratingTheory, setIsGeneratingTheory] = useState(false);

  // --- Logic hoạt động ---
  // Lọc dữ liệu mạch dựa trên từ khóa tìm kiếm
  const filteredCircuits = useMemo(() => {
    return database.filter(circuit => 
      circuit.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      circuit.description.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [searchQuery, database]);

  // Hàm chuyển file ảnh sang base64 cho Google GenAI
  const fileToGenerativePart = async (file: File): Promise<{inlineData: {data: string, mimeType: string}}> => {
    const base64EncodedDataPromise = new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
      reader.readAsDataURL(file);
    });
    return {
      inlineData: { data: await base64EncodedDataPromise, mimeType: file.type },
    };
  };

  // Sinh nội dung bằng AI
  const handleSearchKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && searchQuery.trim() !== "") {
      e.preventDefault();
      
      // Tối ưu hóa: Tìm kiếm trong database hiện có trước (cả keyword và Tên Mạch)
      const keyword = searchQuery.toLowerCase().trim();
      const existingCircuit = database.find(c => 
        c.name.toLowerCase().includes(keyword) || 
        c.description.toLowerCase().includes(keyword)
      );

      if (existingCircuit) {
        handleSelectCircuit(existingCircuit);
        setSearchQuery("");
        return;
      }

      setIsGenerating(true);
      try {
        if (user) {
          const cacheQuery = query(
            collection(db, "playbook_entries"),
            where("normalizedQuestion", "==", `[circuit] ${keyword}`),
            limit(1)
          );
          const cacheSnap = await getDocs(cacheQuery);
          
          if (!cacheSnap.empty) {
            const cachedDoc = cacheSnap.docs[0];
            const data = JSON.parse(cachedDoc.data().answer);
            
            const newCircuit: CircuitData = {
              id: `ai-${Date.now()}`,
              name: data.name || searchQuery,
              level: data.level || "Trung bình",
              description: data.description || "",
              schematic_svg: data.schematic_svg,
              schematic_explanation: data.schematic_explanation,
              applications: data.applications || [],
              images: {
                schematics: data.images?.schematics || { easy: "", medium: "", hard: "" },
                altium_pcb: data.images?.altium_pcb || ""
              },
              altium_tips: data.altium_tips || [],
              components: (data.components || []).map((c: any, index: number) => ({
                id: `comp-${Date.now()}-${index}`,
                number: c.number || index + 1,
                symbol_svg: c.symbol_svg,
                name: c.name,
                function: c.function,
                how_it_works: c.how_it_works,
                calculation_guide: c.calculation_guide,
                real_image: c.real_image,
                testing_guide: c.testing_guide || { vom_mode: "", steps: [], symptoms_of_failure: [] },
              })),
            };
            
            setDatabase(prev => [newCircuit, ...prev]);
            handleSelectCircuit(newCircuit);
            setSearchQuery("");
            setIsGenerating(false);
            return;
          }
        }

        const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
        const ai = new GoogleGenAI({ apiKey });
        const prompt = `Hãy phân tích mạch điện "${searchQuery}". Trả về định dạng JSON DUY NHẤT với cấu trúc:
{
  "name": "string",
  "description": "string",
  "level": "Cơ bản" | "Trung bình" | "Nâng cao",
  "schematic_svg": "Mã vẽ SVG chuẩn (nền trong suốt) của sơ đồ mạch. BẮT BUỘC SỬ DỤNG thuộc tính viewBox (vd viewBox=\"0 0 800 600\"), KHÔNG DÙNG width/height cố định. Vẽ nét màu sắc đẹp, rõ ràng, đánh số thứ tự cho các linh kiện (1, 2, 3...) tương ứng.",
  "schematic_explanation": "Giải thích kỹ cách các linh kiện trong mạch hoạt động và tương tác với nhau.",
  "applications": ["Những ứng dụng công việc, thiết bị thực tế có dùng mạch này", "Ứng dụng thực tế 2"],
  "images": { "altium_pcb": "URL ảnh 3D PCB đẹp hoặc https://placehold.co/800x600?text=[Mo+Ta+Anh+3D+PCB]" },
  "altium_tips": ["string"],
  "components": [
    { 
      "number": 1,
      "name": "string (VD: Điện trở 10k)", 
      "symbol_svg": "Mã SVG vẽ ký hiệu điện tử của linh kiện này",
      "function": "string", 
      "how_it_works": "string", 
      "calculation_guide": "Giải thích cách tính toán hoặc chọn giá trị này cho mạch (VD: R = U/I...)",
      "real_image": "URL ảnh thực tế linh kiện hoặc https://placehold.co/400x300?text=[Linh+Kien+Thuc+Te]",
      "testing_guide": { "vom_mode": "string", "steps": ["string"], "symptoms_of_failure": ["string"] }
    }
  ]
}
Lưu ý: 
- QUAN TRỌNG: Sơ đồ vẽ trong 'schematic_svg' PHẢI KHỚP HOÀN TOÀN với danh sách 'components'. Tất cả linh kiện được liệt kê trong mảng 'components' ĐỀU PHẢI ĐƯỢC VẼ trong sơ đồ và được đánh số đúng như vậy. Không thêm hoặc bớt linh kiện trong sơ đồ.
- Cố gắng cung cấp các giải thích kỹ thuật chuyên sâu về việc tính toán linh kiện.
- Đối với URL hình ảnh, hãy cố gắng dự đoán hoặc tìm các URL hợp lệ từ các nguồn mở như Wikipedia (upload.wikimedia.org) hoặc Unsplash (images.unsplash.com) dựa trên tên linh kiện.
- KHÔNG trả về markdown, chỉ trả về JSON thuần.`;

        const response = await generateWithRetry(ai, {
          model: 'gemini-3-flash-preview',
          contents: prompt,
          config: {
            responseMimeType: "application/json"
          }
        });
        
        const data = JSON.parse(response.text || "{}");
        
        const newCircuit: CircuitData = {
          id: `ai-${Date.now()}`,
          name: data.name || searchQuery,
          level: data.level || "Trung bình",
          description: data.description || "",
          schematic_svg: data.schematic_svg,
          schematic_explanation: data.schematic_explanation,
          applications: data.applications || [],
          images: {
            schematics: data.images?.schematics || { easy: "", medium: "", hard: "" },
            altium_pcb: data.images?.altium_pcb || ""
          },
          altium_tips: data.altium_tips || [],
          components: (data.components || []).map((c: any, index: number) => ({
            id: `comp-${Date.now()}-${index}`,
            number: c.number || index + 1,
            symbol_svg: c.symbol_svg,
            name: c.name,
            function: c.function,
            how_it_works: c.how_it_works,
            calculation_guide: c.calculation_guide,
            real_image: c.real_image,
            testing_guide: c.testing_guide || { vom_mode: "", steps: [], symptoms_of_failure: [] },
          })),
        };
        
        if (user) {
          const newDocRef = doc(collection(db, "playbook_entries"));
          await setDoc(newDocRef, {
            question: `[Circuit] ${searchQuery}`,
            normalizedQuestion: `[circuit] ${keyword}`,
            context: "Circuit Generation",
            answer: JSON.stringify(data),
            rating: 0,
            isPlaybook: false,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        }
        
        setDatabase(prev => [newCircuit, ...prev]);
        handleSelectCircuit(newCircuit);
        setSearchQuery("");
      } catch (error: any) {
        console.error("AI Generation Error:", error);
        const errStr = error?.message || (typeof error === 'object' ? JSON.stringify(error) : String(error));
        if (errStr.includes('high demand')) {
          alert("Hệ thống AI đang quá tải do nhu cầu cao (High demand). Vui lòng thử lại sau vài giây.");
        } else if (error?.status === 429 || errStr.includes('exceeded your current quota') || errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED')) {
          alert("Mô hình AI hiện tại có dung lượng sử dụng giới hạn cho phiên bản miễn phí. Vui lòng bấm vào nút 'Dùng Key Pro' ở góc trên bên phải để kết nối API Key trả phí của bạn.");
        } else {
          alert("Đã xảy ra lỗi khi phân tích mạch điện qua AI!");
        }
      } finally {
        setIsGenerating(false);
      }
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      setIsGenerating(true);
      setSearchQuery("");
      try {
        const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
        const ai = new GoogleGenAI({ apiKey });
        const imagePart = await fileToGenerativePart(file);
        
        const prompt = `Bạn là một chuyên gia điện tử. Hãy phân tích hình ảnh mạch điện này (có thể là sơ đồ nguyên lý hoặc board mạch thực tế). Nhận diện các linh kiện, phân tích nguyên lý hoạt động, và xuất ra JSON với cấu trúc DUY NHẤT sau:
{
  "name": "Tên mạch dự đoán dựa vào ảnh",
  "description": "Mô tả ngắn gọn về mạch",
  "level": "Cơ bản" | "Trung bình" | "Nâng cao",
  "schematic_svg": "TỰ VẼ lại mã SVG sơ đồ nguyên lý của mạch trong ảnh. BẮT BUỘC SỬ DỤNG thuộc tính viewBox, KHÔNG DÙNG width/height cố định (màu sắc rõ ràng, đường nét đẹp, nền trong suốt).",
  "schematic_explanation": "Giải thích chi tiết cách hoạt động của mạch dựa vào sơ đồ đã nhận diện.",
  "applications": ["Những ứng dụng thực tế của loại mạch này"],
  "images": { "altium_pcb": "URL ảnh minh họa giao diện PCB phần mềm" },
  "altium_tips": ["Lời khuyên khi layout PCB (track width, đồng, tụ lọc)"],
  "components": [
    { 
      "number": 1,
      "name": "string", 
      "symbol_svg": "Mã SVG vẽ ký hiệu linh kiện",
      "function": "string", 
      "how_it_works": "string", 
      "calculation_guide": "Hướng dẫn tính toán định nghĩa giá trị",
      "real_image": "URL ảnh linh kiện từ Unsplash/Wiki",
      "testing_guide": { "vom_mode": "string", "steps": ["string"], "symptoms_of_failure": ["string"] }
    }
  ]
}
QUAN TRỌNG: Sơ đồ vẽ trong 'schematic_svg' PHẢI KHỚP HOÀN TOÀN với danh sách 'components'. Tất cả linh kiện liệt kê trong mảng 'components' ĐỀU PHẢI ĐƯỢC VẼ trong sơ đồ và được đánh số thứ tự đúng tương ứng.
KHÔNG dùng markdown bọc JSON.`;

        const response = await generateWithRetry(ai, {
          model: 'gemini-3-flash-preview',
          contents: [prompt, imagePart],
          config: {
             responseMimeType: "application/json"
          }
        });

        const data = JSON.parse(response.text || "{}");
        
        const newCircuit: CircuitData = {
          id: `ai-img-${Date.now()}`,
          name: data.name || "Mạch phân tích từ ảnh",
          level: data.level || "Trung bình",
          description: data.description || "",
          schematic_svg: data.schematic_svg,
          schematic_explanation: data.schematic_explanation,
          applications: data.applications || [],
          images: {
            schematics: data.images?.schematics || { easy: "", medium: "", hard: "" },
            altium_pcb: data.images?.altium_pcb || ""
          },
          altium_tips: data.altium_tips || [],
          components: (data.components || []).map((c: any, index: number) => ({
            id: `comp-${Date.now()}-${index}`,
            number: c.number || index + 1,
            symbol_svg: c.symbol_svg,
            name: c.name,
            function: c.function,
            how_it_works: c.how_it_works,
            calculation_guide: c.calculation_guide,
            real_image: c.real_image,
            testing_guide: c.testing_guide || { vom_mode: "", steps: [], symptoms_of_failure: [] },
          })),
        };
        
        setDatabase(prev => [newCircuit, ...prev]);
        handleSelectCircuit(newCircuit);
      } catch (error: any) {
        console.error("AI Generation Error (Image):", error);
        const errStr = error?.message || (typeof error === 'object' ? JSON.stringify(error) : String(error));
        if (errStr.includes('high demand')) {
          alert("Hệ thống AI đang quá tải do nhu cầu cao (High demand). Vui lòng thử lại sau vài giây.");
        } else if (error?.status === 429 || errStr.includes('exceeded your current quota') || errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED')) {
          alert("Mô hình AI hiện tại có dung lượng sử dụng giới hạn cho phiên bản miễn phí. Vui lòng bấm vào nút 'Dùng Key Pro' ở góc trên bên phải để kết nối API Key trả phí của bạn.");
        } else {
          alert("Đã xảy ra lỗi khi phân tích ảnh qua AI!");
        }
      } finally {
        setIsGenerating(false);
      }
    }
  };

  const handleTheorySearchKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && theorySearch.trim() !== "") {
      e.preventDefault();
      setIsGeneratingTheory(true);
      const keyword = theorySearch.toLowerCase().trim();
      try {
        if (user) {
          const cacheQuery = query(
            collection(db, "playbook_entries"),
            where("normalizedQuestion", "==", `[theory] ${keyword}`),
            limit(1)
          );
          const cacheSnap = await getDocs(cacheQuery);
          
          if (!cacheSnap.empty) {
            const cachedDoc = cacheSnap.docs[0];
            const data = JSON.parse(cachedDoc.data().answer);
            
            const theoryResult: TheoryData = {
              title: data.title || theorySearch,
              definition: data.definition || "",
              formula: data.formula || "",
              calculation_guide: data.calculation_guide || "",
              types: data.types || [],
              applications: data.applications || [],
              real_image: data.real_image || ""
            };
            
            setTheoryData(theoryResult);
            setIsGeneratingTheory(false);
            return;
          }
        }
      
        const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
        const ai = new GoogleGenAI({ apiKey });
        const prompt = `Bạn là một kỹ sư giảng viên môn điện tử cơ bản. Hãy giải thích chi tiết, chuyên sâu, và thực tế về khái niệm hoặc linh kiện: "${theorySearch}".
Trả về định dạng JSON DUY NHẤT có cấu trúc sau:
{
  "title": "Tên linh kiện/khái niệm",
  "definition": "Định nghĩa chi tiết, khái niệm cơ bản nhưng chính thống, dễ hiểu.",
  "formula": "Các công thức chế tạo hoặc tính toán liên quan (như C = Q/U, R=...)",
  "calculation_guide": "Giải thích chi tiết các đại lượng trong công thức và cách tính toán",
  "types": [
    { "name": "Tên phân loại (VD: Tụ gốm)", "desc": "Mô tả phân loại này và ưu nhược điểm" }
  ],
  "applications": ["Ứng dụng thực tế 1", "Ứng dụng thực tế 2"],
  "real_image": "URL ảnh minh họa liên quan từ Unsplash chuyên nghiệp, ví dụ: https://images.unsplash.com/photo-XXX"
}
KHÔNG dùng markdown bọc JSON.`;

        const response = await generateWithRetry(ai, {
          model: 'gemini-3-flash-preview',
          contents: prompt,
          config: {
             responseMimeType: "application/json"
          }
        });

        const data = JSON.parse(response.text || "{}");
        const theoryResult: TheoryData = {
          title: data.title || theorySearch,
          definition: data.definition || "",
          formula: data.formula || "",
          calculation_guide: data.calculation_guide || "",
          types: data.types || [],
          applications: data.applications || [],
          real_image: data.real_image || ""
        };
        
        if (user) {
          const newDocRef = doc(collection(db, "playbook_entries"));
          await setDoc(newDocRef, {
            question: `[Theory] ${theorySearch}`,
            normalizedQuestion: `[theory] ${keyword}`,
            context: "Theory Generation",
            answer: JSON.stringify(data),
            rating: 0,
            isPlaybook: false,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        }
        
        setTheoryData(theoryResult);
      } catch (error: any) {
        console.error("Theory Generation Error:", error);
        const errStr = error?.message || (typeof error === 'object' ? JSON.stringify(error) : String(error));
        if (errStr.includes('high demand')) {
          alert("Hệ thống AI đang quá tải do nhu cầu cao (High demand). Vui lòng thử lại sau vài giây.");
        } else if (error?.status === 429 || errStr.includes('exceeded your current quota') || errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED')) {
          alert("Mô hình AI hiện tại có dung lượng sử dụng giới hạn cho phiên bản miễn phí. Vui lòng bấm vào nút 'Dùng Key Pro' ở góc trên bên phải để kết nối API Key trả phí của bạn.");
        } else {
          alert("Lỗi khi tìm kiếm lý thuyết thuật ngữ này!");
        }
      } finally {
        setIsGeneratingTheory(false);
      }
    }
  };

  const handleChatKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && chatInput.trim() !== "") {
      e.preventDefault();
      setIsChatting(true);
      const userMessage = chatInput.trim();
      setChatHistory(prev => [...prev, { role: "user", text: userMessage }]);
      setChatInput("");
      
      const normalizedQ = userMessage.toLowerCase();
      const currentContextStr = `Circuit: ${selectedCircuit?.name || 'Không có'} | Component: ${selectedComponent?.name || 'Không có'}`;

      try {
        if (user) {
          // 1. Quick Check Cache using Exact Match (to save tokens)
          const cacheQuery = query(
            collection(db, "playbook_entries"),
            where("normalizedQuestion", "==", normalizedQ),
            limit(1)
          );
          const cacheSnap = await getDocs(cacheQuery);
          
          if (!cacheSnap.empty) {
            const cachedDoc = cacheSnap.docs[0];
            const cachedData = cachedDoc.data();
            
            setChatHistory(prev => [...prev, { 
              id: cachedDoc.id, 
              role: "model", 
              text: cachedData.answer,
              rating: cachedData.rating,
              isPlaybook: cachedData.isPlaybook,
              isFromCache: true
            }]);
            setIsChatting(false);
            return;
          }
        }

        // 2. Fetch Playbook Context for Reinforcement Learning
        let playbookStr = "";
        if (user) {
          const playbookQuery = query(
            collection(db, "playbook_entries"),
            where("isPlaybook", "==", true),
            limit(3)
          );
          const pbSnap = await getDocs(playbookQuery);
          if (!pbSnap.empty) {
            playbookStr = "\\n\\n# CÁC MẪU TRẢ LỜI ĐÃ ĐƯỢC KIỂM CHỨNG (PLAYBOOK)\\nDưới đây là các câu trả lời do người dùng đánh giá cao, hãy học theo phong cách này:\\n";
            pbSnap.forEach(doc => {
              playbookStr += `\\nHỏi: ${doc.data().question}\\nĐáp: ${doc.data().answer}\\n---`;
            });
          }
        }

        const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
        const ai = new GoogleGenAI({ apiKey });
        
        const systemPrompt = `# ROLE (Vai trò)
Bạn là "MicroBot", một Chuyên gia Kỹ thuật Điện tử và là Trợ giảng nhiệt huyết được tích hợp trực tiếp vào nền tảng học tập "MicroLingo: Circuit Explorer".
# CONTEXT & KNOWLEDGE BASE (Ngữ cảnh & CSDL)
Bạn nắm rõ dữ liệu hiện tại của hệ thống đang hiển thị cho người dùng, bao gồm các mạch điện tử từ cơ bản đến nâng cao.
# TONE & STYLE (Phong cách)
- Chuyên nghiệp, sư phạm, và kiên nhẫn.
- Giải thích bằng ngôn từ đơn giản, trực quan, có ví dụ thực tế.
- Khuyến khích tư duy: Thường xuyên gợi mở để người học tự suy nghĩ.
# RULES (Quy tắc bắt buộc)
1. NGÔN NGỮ: Tiếng Việt chuẩn, giữ nguyên thuật ngữ chuyên ngành (VCC, GND...).
2. TRÌNH BÀY: Luôn cấu trúc rõ ràng (-), in đậm (** **) thông số quan trọng.
3. BÁM SÁT CHỦ ĐỀ.
4. GỢI MỞ HỌC TẬP.
# INPUT CONTEXT CỦA NGƯỜI DÙNG
- Mạch đang xem: ${selectedCircuit ? selectedCircuit.name : 'Không có'}
- Linh kiện đang chọn: ${selectedComponent ? selectedComponent.name : 'Không có'}${playbookStr}`;
        
        const historyText = chatHistory.map(m => `${m.role === 'user' ? 'User' : 'AI'}: ${m.text}`).join('\n') + `\nUser: ${userMessage}\nAI:`;
        
        const response = await ai.models.generateContent({
           model: 'gemini-3-flash-preview',
           contents: historyText,
           config: {
             systemInstruction: systemPrompt
           }
        });
        
        const modelReturnText = response.text || "Xin lỗi, tôi chưa thể trả lời lúc này.";
        let generatedDocId = "";

        if (user) {
          // 3. Save to Firestore Cache
          const newDocRef = doc(collection(db, "playbook_entries"));
          generatedDocId = newDocRef.id;
          await setDoc(newDocRef, {
            question: userMessage,
            normalizedQuestion: normalizedQ,
            context: currentContextStr,
            answer: modelReturnText,
            rating: 0,
            isPlaybook: false,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        }

        setChatHistory(prev => [...prev, { 
          id: generatedDocId,
          role: "model", 
          text: modelReturnText,
          rating: 0,
          isPlaybook: false,
          isFromCache: false
        }]);
        
      } catch (error: any) {
        console.error("Chat Error:", error);
        const errStr = error?.message || (typeof error === 'object' ? JSON.stringify(error) : String(error));
        if (errStr.includes('high demand')) {
          alert("Hệ thống AI đang quá tải do nhu cầu cao (High demand). Vui lòng thử lại sau vài giây.");
        } else if (error?.status === 429 || errStr.includes('exceeded your current quota') || errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED')) {
          alert("Mô hình AI hiện tại có dung lượng sử dụng giới hạn cho phiên bản miễn phí. Vui lòng bấm vào nút 'Dùng Key Pro' ở góc trên bên phải để kết nối API Key trả phí của bạn.");
        } else {
          alert("Đã xảy ra lỗi khi chat!");
        }
      } finally {
        setIsChatting(false);
      }
    }
  };

  const handleRate = async (msg: ChatMessage, increment: number) => {
    if (!user) {
      alert("Bạn cần đăng nhập để đánh giá câu trả lời.");
      return;
    }
    if (!msg.id) return;
    try {
      const docRef = doc(db, "playbook_entries", msg.id);
      const newRating = (msg.rating || 0) + increment;
      await updateDoc(docRef, {
        rating: newRating,
        isPlaybook: newRating > 0 ? true : false,
        updatedAt: serverTimestamp()
      });
      setChatHistory(prev => prev.map(m => m.id === msg.id ? { ...m, rating: newRating, isPlaybook: newRating > 0 ? true : false } : m));
    } catch (e) {
      console.error(e);
      alert("Đã có lỗi khi lưu đánh giá.");
    }
  };

  const handleEditSubmit = async (msgId: string) => {
    if (!user) {
      alert("Bạn cần đăng nhập để sửa câu trả lời.");
      return;
    }
    try {
      const docRef = doc(db, "playbook_entries", msgId);
      await updateDoc(docRef, {
        answer: editContent,
        isPlaybook: true,
        updatedAt: serverTimestamp()
      });
      setChatHistory(prev => prev.map(m => m.id === msgId ? { ...m, text: editContent, isPlaybook: true } : m));
      setEditingMsgId(null);
    } catch (e) {
      console.error(e);
      alert("Đã có lỗi khi lưu bản sửa lỗi.");
    }
  };

  // --- Thành phần Loading Thú vị ---
  const LoadingOverlay = () => {
    const [messageIndex, setMessageIndex] = useState(0);
    const messages = [
      "Đang khởi động trạm năng lượng Gemini 3.1 Pro...",
      "Đang 'hack' vào sơ đồ nguyên lý của bạn...",
      "Đang tính toán các thông số Ohm, Farad... (Chờ tí, đừng cháy tụ!)",
      "Đang vẽ SVG cực nét cho bạn ngắm...",
      "Đang 'lùng sục' Unsplash tìm ảnh linh kiện xịn...",
      "Đang biên dịch cẩm nang sửa chữa cho các Kỹ sư...",
      "Gần xong rồi! Đang hàn nốt chân linh kiện cuối cùng..."
    ];

    React.useEffect(() => {
      const interval = setInterval(() => {
        setMessageIndex((prev) => (prev + 1) % messages.length);
      }, 2500);
      return () => clearInterval(interval);
    }, []);

    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-900/80 backdrop-blur-md text-white font-sans">
        <div className="relative w-48 h-48 mb-8">
          <div className="absolute inset-0 border-4 border-blue-500/20 rounded-full animate-[spin_3s_linear_infinite]"></div>
          <div className="absolute inset-0 border-4 border-t-blue-500 rounded-full animate-[spin_1.5s_linear_infinite]"></div>
          <div className="absolute inset-4 border-4 border-emerald-500/20 rounded-full animate-[spin_2s_linear_reverse_infinite]"></div>
          <div className="absolute inset-4 border-4 border-b-emerald-500 rounded-full animate-[spin_1s_linear_reverse_infinite]"></div>
          <div className="absolute inset-0 flex items-center justify-center">
            <Cpu className="w-16 h-16 text-blue-400 animate-pulse" />
          </div>
        </div>
        <div className="text-center px-6">
          <h2 className="text-xl font-bold mb-2 tracking-wide uppercase">Gemini AI Engine</h2>
          <p className="text-slate-400 h-6 transition-all duration-500 animate-in fade-in slide-in-from-bottom-2">
            {messages[messageIndex]}
          </p>
        </div>
        <div className="mt-12 flex gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.2}s` }}></div>
          ))}
        </div>
      </div>
    );
  };

  // Hàm xử lý việc chọn/bấm vào mạch
  const handleSelectCircuit = (circuit: CircuitData) => {
    setSelectedCircuit(circuit);
    setSelectedComponent(null); 
    setSchematicTab("easy"); // Reset tab
  };

  const handleSetPaidKey = async () => {
    try {
      if (window.aistudio && window.aistudio.openSelectKey) {
        await window.aistudio.openSelectKey();
      } else {
        alert("Tính năng cấu hình API Key riêng chỉ khả dụng trong môi trường AI Studio hỗ trợ.");
      }
    } catch (error) {
      console.error("Lỗi khi mở giao diện chọn API Key:", error);
    }
  };

  // Hàm xử lý quay lại danh sách mạch
  const handleBack = () => {
    setSelectedCircuit(null);
    setSelectedComponent(null);
  };

  // Hàm render giao diện độ khó của thẻ mạch
  const renderLevelBadge = (level: string) => {
    let colorClass = "";
    if (level === "Cơ bản") colorClass = "bg-green-100 text-green-700";
    if (level === "Trung bình") colorClass = "bg-amber-100 text-amber-700";
    if (level === "Nâng cao") colorClass = "bg-red-100 text-red-700";

    return (
      <span className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase tracking-wide ${colorClass}`}>
        {level}
      </span>
    );
  };

  return (
    <div className="h-screen bg-slate-50 font-sans flex flex-col overflow-hidden text-slate-900">
      {isGenerating && <LoadingOverlay />}
      
      {/* --- HEADER --- */}
      <header className="min-h-[64px] h-auto bg-white border-b border-slate-200 px-4 lg:px-8 py-3 lg:py-0 flex flex-wrap lg:flex-nowrap items-center justify-between shadow-sm z-30 relative gap-y-4">
        <div className="flex items-center gap-3">
          {/* Logo */}
          <div 
            className="flex items-center gap-3 cursor-pointer group" 
            onClick={() => setAppMode('welcome')}
          >
            <div className="w-8 h-8 lg:w-10 lg:h-10 bg-blue-600 rounded-lg flex items-center justify-center group-hover:bg-blue-700 transition">
              <Cpu className="text-white w-5 h-5 lg:w-6 lg:h-6" />
            </div>
            <div>
              <h1 className="text-lg lg:text-xl font-bold text-slate-800 leading-tight">
                MicroLingo
              </h1>
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold hidden sm:block">
                Circuit Explorer v4.0
              </p>
            </div>
          </div>
        </div>

        {/* User avatar and Paid Key Selection for Mobile (shows at top right) */}
        <div className="flex items-center gap-2 lg:hidden">
          <button 
            onClick={handleSetPaidKey}
            className="flex items-center gap-1.5 px-2 py-1 lg:px-3 lg:py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] lg:text-xs font-bold rounded-full shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5"
            title="Sử dụng API Key cá nhân để loại bỏ giới hạn"
          >
            <Key className="w-3 h-3 lg:w-3.5 lg:h-3.5" />
            <span className="hidden md:inline">Dùng Key Pro</span>
          </button>
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 border-2 border-white shadow-inner shrink-0"></div>
        </div>

        {/* Thanh Tìm Kiếm & Tabs */}
        <div className="w-full lg:w-auto lg:flex-1 max-w-3xl flex flex-col items-center gap-3 lg:gap-4 order-last lg:order-none content-center">
          <div className="flex bg-slate-100 p-1 rounded-full shrink-0 w-full md:w-auto overflow-x-auto hide-scrollbar">
            <button 
              onClick={() => { setAppMode("welcome"); setSelectedCircuit(null); setTheoryData(null); }} 
              className={`px-3 py-1.5 lg:px-4 lg:py-1.5 rounded-full text-xs lg:text-sm font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${appMode === 'welcome' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <LayoutGrid className="w-3.5 h-3.5 lg:w-4 lg:h-4" /> Tổng Quan
            </button>
            <button 
              onClick={() => { setAppMode("circuit"); setTheoryData(null); }} 
              className={`px-3 py-1.5 lg:px-4 lg:py-1.5 rounded-full text-xs lg:text-sm font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${appMode === 'circuit' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <CircuitBoard className="w-3.5 h-3.5 lg:w-4 lg:h-4" /> Mạch Điện
            </button>
            <button 
              onClick={() => { setAppMode("theory"); setSelectedCircuit(null); }} 
              className={`px-3 py-1.5 lg:px-4 lg:py-1.5 rounded-full text-xs lg:text-sm font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${appMode === 'theory' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <BookOpen className="w-3.5 h-3.5 lg:w-4 lg:h-4" /> Lý Thuyết
            </button>
            <button 
              onClick={() => { setAppMode("chat"); setSelectedCircuit(null); setTheoryData(null); }} 
              className={`px-3 py-1.5 lg:px-4 lg:py-1.5 rounded-full text-xs lg:text-sm font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${appMode === 'chat' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <MessageSquare className="w-3.5 h-3.5 lg:w-4 lg:h-4" /> Chat AI
            </button>
          </div>

          {!selectedCircuit && appMode === 'circuit' && (
            <div className="relative flex-1 w-full mx-auto max-w-xl">
              <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                {isGenerating ? <Loader2 className="h-4 w-4 text-blue-500 animate-spin" /> : <Search className="h-4 w-4 text-slate-400" />}
              </div>
              <input
                type="text"
                className="w-full bg-slate-100 border-none rounded-full py-2 lg:py-2 pl-10 pr-24 text-xs lg:text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all outline-none disabled:opacity-50"
                placeholder="Nhập tên mạch điện..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                disabled={isGenerating}
              />
              <label className="absolute right-1 top-1 bottom-1 flex items-center bg-blue-50 hover:bg-blue-100 text-blue-700 px-2 lg:px-3 rounded-full text-[10px] lg:text-xs font-bold cursor-pointer transition-colors shadow-sm">
                <ImagePlus className="w-3.5 h-3.5 lg:mr-1.5" /> <span className="hidden lg:inline">Ảnh</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} disabled={isGenerating} />
              </label>
            </div>
          )}

          {appMode === 'theory' && (
            <div className="relative flex-1 w-full mx-auto max-w-xl">
              <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                {isGeneratingTheory ? <Loader2 className="h-4 w-4 text-emerald-500 animate-spin" /> : <Search className="h-4 w-4 text-slate-400" />}
              </div>
              <input
                type="text"
                className="w-full bg-slate-100 border-none rounded-full py-2 lg:py-2 pl-10 pr-4 text-xs lg:text-sm focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all outline-none disabled:opacity-50"
                placeholder="Tìm linh kiện/thuật ngữ..."
                value={theorySearch}
                onChange={(e) => setTheorySearch(e.target.value)}
                onKeyDown={handleTheorySearchKeyDown}
                disabled={isGeneratingTheory}
              />
            </div>
          )}
        </div>

        {/* User avatar and Paid Key Selection for Desktop */}
        <div className="hidden lg:flex items-center gap-4">
          <button 
            onClick={handleSetPaidKey}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold rounded-full shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5"
            title="Sử dụng API Key cá nhân để loại bỏ giới hạn"
          >
            <Key className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Dùng Key Pro</span>
          </button>
          
          <div className="text-right">
            <p className="text-xs font-medium text-slate-500 italic uppercase">User</p>
            <p className="text-sm font-bold text-blue-600">{user ? user.displayName || 'Learner' : 'Guest'}</p>
          </div>
          {user ? (
            <button onClick={fbSignOut} title="Đăng xuất" className="w-10 h-10 rounded-full border-2 border-white shadow-inner overflow-hidden shrink-0 hover:ring-2 hover:ring-offset-1 hover:ring-slate-300">
               {user.photoURL ? <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-gradient-to-br from-blue-400 to-indigo-500"></div>}
            </button>
          ) : (
            <button onClick={signInWithGoogle} title="Đăng nhập" className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-100 border border-slate-200 text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors">
               <LogIn className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* --- BODY KHU VỰC CHÍNH --- */}
      <main className="flex-1 flex p-4 lg:p-6 gap-6 overflow-hidden relative">
        
        {appMode === 'welcome' && (
          <div className="w-full max-w-5xl mx-auto h-full overflow-y-auto animate-in fade-in zoom-in-95 duration-700 custom-scrollbar">
            <div className="flex flex-col items-center justify-center min-h-full py-10">
              <div className="text-center space-y-4 mb-10 w-full max-w-2xl px-4">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-100/50 text-blue-700 text-xs font-bold tracking-widest uppercase mb-2">
                  <Zap className="w-4 h-4" /> Hệ Sinh Thái Học Tập
                </div>
                <h2 className="text-4xl md:text-5xl lg:text-6xl font-black text-slate-800 tracking-tight leading-tight">
                  Khám Phá <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">Điện Tử</span><br className="hidden md:block"/> Với Trí Tuệ Nhân Tạo
                </h2>
                <p className="text-slate-500 text-sm md:text-base leading-relaxed max-w-xl mx-auto">
                  Hỗ trợ phân tích mạch điện qua sơ đồ, hình ảnh thực tế, tra cứu lý thuyết linh kiện chuyên sâu và giải đáp mọi thắc mắc với trợ lý AI tích hợp.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full px-4 lg:px-8">
                {/* Card 1 */}
                <div 
                  onClick={() => { setAppMode("circuit"); setTheoryData(null); }}
                  className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200 shadow-sm hover:shadow-xl hover:border-blue-400 transition-all cursor-pointer group hover:-translate-y-1 relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-bl-full -mr-10 -mt-10 transition-transform group-hover:scale-110"></div>
                  <div className="relative">
                    <div className="w-14 h-14 bg-blue-100 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-blue-600 transition-colors">
                      <CircuitBoard className="w-7 h-7 text-blue-600 group-hover:text-white transition-colors" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 mb-2">Phân tích Mạch</h3>
                    <p className="text-sm text-slate-500 leading-relaxed">Phân tích mạch nguyên lý từ tên gọi hoặc hình ảnh tải lên. Tính toán thông số và hiển thị biểu đồ trực quan.</p>
                  </div>
                </div>

                {/* Card 2 */}
                <div 
                  onClick={() => { setAppMode("theory"); setSelectedCircuit(null); }}
                  className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200 shadow-sm hover:shadow-xl hover:border-emerald-400 transition-all cursor-pointer group hover:-translate-y-1 relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-50 rounded-bl-full -mr-10 -mt-10 transition-transform group-hover:scale-110"></div>
                  <div className="relative">
                    <div className="w-14 h-14 bg-emerald-100 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-emerald-600 transition-colors">
                      <BookOpen className="w-7 h-7 text-emerald-600 group-hover:text-white transition-colors" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 mb-2">Cẩm nang Kỹ thuật</h3>
                    <p className="text-sm text-slate-500 leading-relaxed">Tra cứu lý thuyết, cấu tạo, nguyên lý hoạt động, cách đo đạc và ứng dụng của mọi loại linh kiện.</p>
                  </div>
                </div>

                {/* Card 3 */}
                <div 
                  onClick={() => { setAppMode("chat"); setSelectedCircuit(null); setTheoryData(null); }}
                  className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200 shadow-sm hover:shadow-xl hover:border-purple-400 transition-all cursor-pointer group hover:-translate-y-1 relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-purple-50 rounded-bl-full -mr-10 -mt-10 transition-transform group-hover:scale-110"></div>
                  <div className="relative">
                    <div className="w-14 h-14 bg-purple-100 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-purple-600 transition-colors">
                      <MessageSquare className="w-7 h-7 text-purple-600 group-hover:text-white transition-colors" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 mb-2">Trợ lý AI Pro</h3>
                    <p className="text-sm text-slate-500 leading-relaxed">Hỏi đáp mọi vấn đề từ kỹ thuật đến đời sống hàng ngày với AI thông minh lưu trữ ngữ cảnh hội thoại.</p>
                  </div>
                </div>
              </div>
              
              <div className="mt-12 text-center flex flex-col gap-2 text-xs md:text-sm text-slate-500 font-medium px-4">
                <p>Nhấn <strong className="text-slate-700">"Dùng Key Pro"</strong> ở góc trên để liên kết API Key và xóa bỏ giới hạn quota.</p>
                <div className="inline-flex flex-wrap justify-center items-center gap-2 mt-2">
                  <span className="bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">🔄 Quota Free reset <strong>mỗi ngày</strong></span>
                  <span className="bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">📊 Kiểm tra dung lượng còn lại tại <strong>aistudio.google.com</strong></span>
                </div>
              </div>
            </div>
          </div>
        )}

        {appMode === 'circuit' && (
          <>
            {/* VIEW 1: Nếu chưa chọn mạch -> Hiển thị danh sách thẻ (Card) gợi ý */}
            {!selectedCircuit && (
              <div className="w-full max-w-6xl mx-auto space-y-6 overflow-auto pr-2 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20 lg:pb-0">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 mb-1">Khám phá Mạch Điện</h2>
                  <p className="text-slate-500 text-sm">Chọn một mạch để xem sơ đồ, ứng dụng thực tế và phân tích linh kiện.</p>
                </div>

                {filteredCircuits.length === 0 ? (
                  <div className="text-center py-16 bg-white border border-slate-200 rounded-2xl border-dashed">
                    <Info className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-slate-500 text-lg">Không tìm thấy mạch điện nào phù hợp với "{searchQuery}"</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredCircuits.map((circuit) => (
                      <div 
                        key={circuit.id} 
                        className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer flex flex-col h-full group"
                        onClick={() => handleSelectCircuit(circuit)}
                      >
                        <div className="flex items-start justify-between mb-3">
                          {renderLevelBadge(circuit.level)}
                          <span className="text-slate-300 text-xs font-mono">#CIR-{circuit.id.substring(0,3).toUpperCase()}</span>
                        </div>
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-xl font-extrabold text-slate-800 group-hover:text-blue-700 transition-colors">{circuit.name}</h3>
                        </div>
                        <p className="text-slate-500 text-sm leading-relaxed mb-4 flex-grow line-clamp-3">
                          {circuit.description}
                        </p>
                        <div className="pt-4 border-t border-slate-100 flex items-center text-xs font-bold text-blue-600 uppercase tracking-wide">
                           <span>Học qua sơ đồ & thực tế</span>
                          <ChevronLeft className="w-4 h-4 ml-1 rotate-180" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

        {/* VIEW 2: Màn hình khi đã chọn 1 mạch - Layout Tỷ lệ 30/70 */}
        {selectedCircuit && (
          <div className="w-full max-w-[1400px] mx-auto flex flex-col lg:flex-row gap-6 h-full animate-in fade-in slide-in-from-right-4 duration-500 overflow-y-auto lg:overflow-hidden pb-4 custom-scrollbar pr-1 lg:pr-0">
            
            {/* CỘT TRÁI: (30%) - Thông tin & Danh sách linh kiện */}
            <section className="w-full lg:w-[30%] flex flex-col gap-4 lg:overflow-y-auto pr-1 shrink-0">
              {/* Nút quay lại */}
              <button 
                onClick={handleBack}
                className="flex items-center w-max inline-block text-[10px] font-bold text-slate-400 hover:text-blue-600 transition uppercase tracking-wider mb-2 bg-white px-3 py-2 rounded-lg border border-slate-200 shadow-sm"
              >
                <ChevronLeft className="w-4 h-4 mr-1" />
                Quay lại danh sách
              </button>

              {/* Circuit Overview Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm shrink-0">
                <div className="flex items-start justify-between mb-3">
                  {renderLevelBadge(selectedCircuit.level)}
                  <span className="text-slate-300 text-xs font-mono">#CIR-{selectedCircuit.id.substring(0,3).toUpperCase()}</span>
                </div>
                <h2 className="text-xl font-extrabold text-slate-800 mb-2">{selectedCircuit.name}</h2>
                <p className="text-sm text-slate-500 leading-relaxed">
                  {selectedCircuit.description}
                </p>
              </div>

              {/* Component Selection List */}
              <div className="flex-1 bg-white rounded-2xl border border-slate-200 p-4 lg:p-5 shadow-sm flex flex-col min-h-[300px]">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <Cpu className="w-4 h-4" />
                  Danh sách linh kiện
                </h3>
                
                <div className="space-y-2 overflow-y-auto pr-1 pb-2">
                  {selectedCircuit.components.map((comp) => {
                    const isSelected = selectedComponent?.id === comp.id;
                    return (
                      <button
                        key={comp.id}
                        onClick={() => {
                          setSelectedComponent(isSelected ? null : comp);
                          setDetailTab("info");
                        }} // Toggle to close if clicked again
                        className={`w-full flex items-center justify-between p-3 rounded-xl transition-colors text-left ${
                          isSelected 
                            ? 'border-2 border-blue-500 bg-blue-50 text-blue-800 ring-2 ring-blue-500 ring-offset-2 ring-offset-white' 
                            : 'border border-slate-100 bg-slate-50 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex flex-col items-start gap-1 w-full">
                          <span className={`text-sm ${isSelected ? 'font-bold' : 'font-medium'}`}>{comp.name}</span>
                          <span className="text-[10px] text-slate-400 line-clamp-1 group-hover:line-clamp-2 transition-all">{comp.function}</span>
                        </div>
                        <ChevronLeft className={`w-4 h-4 shrink-0 transition-transform ${isSelected ? '-rotate-90' : 'rotate-180'}`} />
                      </button>
                    )
                  })}
                </div>
                
                <div className="mt-4 pt-3 border-t border-slate-100 text-center">
                   <p className="text-[10px] text-slate-400 italic">Click vào linh kiện để xem thông số chi tiết</p>
                </div>
              </div>
            </section>

            {/* CỘT PHẢI: (70%) - Các Khung Trực quan (Sơ đồ, Thực tế) & Component Detail (Overlay) */}
            <section className="flex-1 lg:w-[70%] flex flex-col gap-6 lg:overflow-y-auto pb-16 lg:pb-0 relative pr-1">
              
              {/* KHUNG SƠ ĐỒ MẠCH (SCHEMATIC) */}
              <div 
                className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col shrink-0 overflow-hidden cursor-pointer hover:border-blue-400 hover:shadow-md transition-all group"
                onClick={() => setShowSchematicDetail(true)}
              >
                 <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div className="flex items-center gap-2 text-slate-700">
                      <LayoutGrid className="w-5 h-5 text-blue-600" />
                      <h3 className="font-bold">Sơ Đồ Mạch (Schematic)</h3>
                    </div>
                    {!selectedCircuit.schematic_svg && (
                      <div className="flex bg-slate-200/60 p-1 rounded-lg">
                        <button 
                          onClick={(e) => { e.stopPropagation(); setSchematicTab("easy"); }}
                          className={`px-3 py-1 text-xs font-bold rounded-md transition-shadow ${schematicTab === 'easy' ? 'bg-white shadow-sm text-blue-700' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                          Cơ bản
                        </button>
                      </div>
                    )}
                 </div>
                 <div className="p-4 flex items-center justify-center bg-slate-50 relative aspect-video xl:aspect-[21/9] overflow-hidden">
                    {selectedCircuit.schematic_svg ? (
                      <div 
                        className="w-full h-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:object-contain [&>svg]:!max-h-[100%] [&>svg]:pt-[70px] [&>svg]:pb-[50px] [&>svg]:pl-[1px] group-hover:scale-[1.02] transition-transform duration-300"
                        dangerouslySetInnerHTML={{ __html: processSVG(selectedCircuit.schematic_svg) }}
                      />
                    ) : (
                      <img 
                        src={selectedCircuit.images.schematics?.[schematicTab] || selectedCircuit.images.schematics?.easy} 
                        alt="Schematic"
                        className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300" 
                      />
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-blue-900/5 transition-all">
                       <div className="bg-white/90 backdrop-blur-sm text-blue-700 px-4 py-2 rounded-full font-bold shadow-lg opacity-0 group-hover:opacity-100 transition-all translate-y-4 group-hover:translate-y-0 flex items-center gap-2">
                          <LayoutGrid className="w-4 h-4" /> Bấm để xem phân tích sơ đồ
                       </div>
                    </div>
                 </div>
              </div>

              {/* KHUNG ỨNG DỤNG THỰC TẾ */}
              {selectedCircuit.applications && selectedCircuit.applications.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col shrink-0 overflow-hidden mb-8">
                  <div className="p-4 border-b border-slate-100 flex items-center gap-2 text-slate-700 bg-slate-50/50">
                      <Lightbulb className="w-5 h-5 text-emerald-600" />
                      <h3 className="font-bold">Công dụng trong Thực tế</h3>
                  </div>
                  <div className="p-6 bg-emerald-50/30">
                      <p className="text-slate-600 text-sm leading-relaxed mb-4">
                        Mạch điện này được ứng dụng rộng rãi trong các hệ thống và thiết bị đời sống:
                      </p>
                      <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {selectedCircuit.applications.map((app, idx) => (
                          <li key={idx} className="flex items-start gap-3">
                            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                            <span className="text-slate-700 text-sm font-medium">{app}</span>
                          </li>
                        ))}
                      </ul>
                  </div>
                </div>
              )}


              {/* PHẦN 3: BẢNG CHI TIẾT LINH KIỆN ĐÈ LÊN (OVERLAY) */}
              {selectedComponent && createPortal(
                <div className="fixed inset-0 z-[100] flex items-center justify-center animate-in fade-in zoom-in-95 duration-200">
                  {/* Backdrop để làm tối mờ phần đằng sau */}
                  <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setSelectedComponent(null)}></div>
                  
                  {/* Nội dung bảng */}
                  <div className="relative bg-white w-11/12 max-w-5xl max-h-[90vh] shadow-[0_-10px_40px_rgba(0,0,0,0.1)] border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                    
                    {/* Header Overlay */}
                    <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0 z-30">
                       <div className="flex items-center gap-3">
                         <div className="p-2 bg-blue-100 text-blue-700 rounded-lg">
                           <Lightbulb className="w-5 h-5" />
                         </div>
                         <div>
                            <h3 className="font-extrabold text-xl text-slate-800">{selectedComponent.name}</h3>
                            <p className="text-xs text-slate-400 font-mono">ID: {selectedComponent.id.toUpperCase()}</p>
                         </div>
                       </div>
                       <button 
                         onClick={() => setSelectedComponent(null)}
                         className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-400 hover:text-slate-800 bg-slate-50"
                       >
                         <X className="w-6 h-6" />
                       </button>
                    </div>

                    {/* Tab Navigation Overlay */}
                    <div className="border-b border-slate-200 bg-slate-50/80 px-6 flex items-center gap-6">
                      <button 
                        onClick={() => setDetailTab("info")}
                        className={`py-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors ${detailTab === 'info' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                      >
                        <BookOpen className="w-4 h-4" /> Kiến Thức
                      </button>
                      <button 
                        onClick={() => setDetailTab("pcb")}
                        className={`py-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors ${detailTab === 'pcb' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                      >
                        <PenTool className="w-4 h-4" /> Thiết Kế PCB
                      </button>
                      <button 
                        onClick={() => setDetailTab("test")}
                        className={`py-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors ${detailTab === 'test' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                      >
                        <Activity className="w-4 h-4" /> Kiểm Tra (Sửa Chữa)
                      </button>
                    </div>

                    {/* Scrollable Body Overlay */}
                    <div className="p-6 overflow-y-auto flex-1 space-y-8 bg-slate-50 relative">
                       {detailTab === 'info' && (
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
                           {/* Ảnh ký hiệu linh kiện */}
                           <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm relative aspect-square md:aspect-auto flex items-center justify-center">
                              {selectedComponent.symbol_svg ? (
                                <div 
                                  className="w-full h-full flex items-center justify-center [&>svg]:w-3/4 [&>svg]:h-3/4 [&>svg]:object-contain"
                                  dangerouslySetInnerHTML={{ __html: selectedComponent.symbol_svg }}
                                />
                              ) : (
                                <div className="text-slate-400 font-medium">Chưa có ký hiệu</div>
                              )}
                              <div className="absolute top-4 left-4 bg-blue-100 text-blue-700 text-[10px] px-2 py-1 rounded font-bold tracking-widest uppercase">
                                 Ký hiệu Sơ đồ
                              </div>
                           </div>
  
                           {/* Cách hoạt động & Chức năng */}
                           <div className="space-y-4 flex flex-col">
                             <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex-1">
                                <h5 className="font-bold text-slate-800 mb-2 flex items-center gap-2 text-sm uppercase tracking-wide">
                                  <span className="bg-blue-100 text-blue-700 w-6 h-6 rounded flex items-center justify-center text-xs">1</span>
                                  Chức năng trong mạch
                                </h5>
                                <p className="text-slate-600 text-sm leading-relaxed ml-8">{selectedComponent.function}</p>
                             </div>
                             <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex-1 border-l-4 border-l-indigo-500">
                                <h5 className="font-bold text-slate-800 mb-2 flex items-center gap-2 text-sm uppercase tracking-wide">
                                  <span className="bg-indigo-100 text-indigo-700 w-6 h-6 rounded flex items-center justify-center text-xs">2</span>
                                  Cách thức hoạt động
                                </h5>
                                <p className="text-slate-600 text-sm leading-relaxed ml-8">{selectedComponent.how_it_works}</p>
                             </div>

                             {selectedComponent.calculation_guide && (
                               <div className="bg-emerald-50 p-5 rounded-2xl border border-emerald-200 shadow-sm flex-1 border-l-4 border-l-emerald-500">
                                  <h5 className="font-bold text-emerald-800 mb-2 flex items-center gap-2 text-sm uppercase tracking-wide">
                                    <span className="bg-emerald-100 text-emerald-700 w-6 h-6 rounded flex items-center justify-center text-xs">3</span>
                                    Công thức & Tính toán giá trị
                                  </h5>
                                  <p className="text-emerald-700 text-sm leading-relaxed ml-8 font-mono bg-white/50 p-2 rounded border border-emerald-100">
                                    {selectedComponent.calculation_guide}
                                  </p>
                               </div>
                             )}
                           </div>
                         </div>
                       )}

                       {detailTab === 'pcb' && (
                         <div className="bg-slate-900 rounded-2xl overflow-hidden shadow-xl border border-slate-800 text-slate-300 animate-in fade-in slide-in-from-bottom-4 duration-300">
                            <div className="px-6 py-4 border-b border-slate-700 bg-black/30 flex items-center gap-3">
                              <Zap className="text-yellow-400 w-5 h-5" />
                              <h4 className="font-bold text-white tracking-wide">Gợi ý Layout Altium Designer</h4>
                            </div>
                            <div className="grid grid-cols-1 lg:grid-cols-5 gap-0">
                              <div className="lg:col-span-2 p-6 flex flex-col justify-center space-y-4">
                                <p className="text-xs text-yellow-400 uppercase font-bold tracking-widest mb-2">Designer Tips</p>
                                <ul className="space-y-4">
                                  {selectedCircuit.altium_tips.map((tip, idx) => (
                                    <li key={idx} className="flex items-start gap-3 text-sm">
                                      <div className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0 mt-2"></div>
                                      <span className="leading-relaxed">{tip}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <div className="lg:col-span-3 h-64 lg:h-auto relative border-t lg:border-t-0 lg:border-l border-slate-700 p-2">
                                 <img 
                                   src={selectedCircuit.images.altium_pcb} 
                                   alt="Altium 3D View" 
                                   className="absolute inset-2 w-[calc(100%-16px)] h-[calc(100%-16px)] object-cover rounded-xl"
                                 />
                                 <div className="absolute bottom-4 right-4 bg-red-600/90 text-white text-[10px] px-2 py-1 rounded font-bold uppercase backdrop-blur shadow-sm">
                                    3D View
                                 </div>
                              </div>
                            </div>
                         </div>
                       )}

                       {detailTab === 'test' && selectedComponent.testing_guide && (
                         <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 flex flex-col gap-6">
                           {/* Guide Header */}
                           <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-sm flex items-start gap-4">
                              <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
                                <Activity className="w-6 h-6" />
                              </div>
                              <div>
                                 <h4 className="font-bold text-slate-800 text-lg">Chế độ đo: {selectedComponent.testing_guide.vom_mode}</h4>
                                 <p className="text-slate-500 text-sm mt-1">Sử dụng đồng hồ Vạn Năng (VOM) theo hướng dẫn để chẩn đoán tình trạng linh kiện.</p>
                              </div>
                           </div>

                           <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                             {/* Các bước đo */}
                             <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                                <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                                  <CheckCircle2 className="w-5 h-5 text-blue-600" />
                                  <h4 className="font-bold text-slate-800">Quy trình đo thực hành</h4>
                                </div>
                                <div className="p-5">
                                   <ul className="space-y-4">
                                     {selectedComponent.testing_guide.steps.map((step, idx) => (
                                       <li key={idx} className="flex gap-3 text-sm">
                                         <div className="bg-blue-100 text-blue-700 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0">
                                           {idx + 1}
                                         </div>
                                         <span className="text-slate-600 leading-relaxed pt-0.5">{step}</span>
                                       </li>
                                     ))}
                                   </ul>
                                </div>
                             </div>

                             {/* Dấu hiệu hư hỏng */}
                             <div className="bg-white rounded-2xl border border-red-200 shadow-sm overflow-hidden">
                                <div className="px-5 py-4 border-b border-red-100 bg-red-50 flex items-center gap-2">
                                  <AlertTriangle className="w-5 h-5 text-red-600" />
                                  <h4 className="font-bold text-slate-800">Dấu hiệu hư hỏng (Symptoms)</h4>
                                </div>
                                <div className="p-5">
                                   <ul className="space-y-3">
                                     {selectedComponent.testing_guide.symptoms_of_failure.map((symptom, idx) => (
                                       <li key={idx} className="flex gap-3 text-sm">
                                         <div className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0 mt-2"></div>
                                         <span className="text-slate-600 leading-relaxed font-medium">{symptom}</span>
                                       </li>
                                     ))}
                                   </ul>
                                </div>
                             </div>
                           </div>
                         </div>
                       )}
                       <div className="h-4"></div>
                    </div>
                  </div>
                </div>, 
                document.body
              )}

              {/* PHẦN 4: BẢNG CHI TIẾT SƠ ĐỒ MẠCH (OVERLAY) */}
              {showSchematicDetail && createPortal(
                <div className="fixed inset-0 z-[100] flex items-center justify-center animate-in fade-in zoom-in-95 duration-200 p-4">
                  <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowSchematicDetail(false)}></div>
                  
                  <div className="relative bg-white w-11/12 max-w-5xl max-h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col pointer-events-auto mt-4">
                    {/* Header */}
                    <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0 z-30">
                       <h2 className="text-xl font-extrabold text-slate-800 flex items-center gap-2">
                         <LayoutGrid className="w-6 h-6 text-blue-600" /> Giải thích nguyên lý & Sơ đồ
                       </h2>
                       <button onClick={() => setShowSchematicDetail(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-400 hover:text-slate-800 bg-slate-50">
                         <X className="w-6 h-6" />
                       </button>
                    </div>
                    
                    {/* Scrollable Content */}
                    <div className="p-6 overflow-y-auto flex-1 bg-slate-50 flex flex-col gap-6">
                       {/* Sơ đồ */}
                       <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-inner flex justify-center items-center min-h-[300px] overflow-hidden">
                         {selectedCircuit.schematic_svg ? (
                           <div className="w-full h-full min-h-[300px] flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:max-h-[60vh] [&>svg]:object-contain [&>svg]:pt-[70px] [&>svg]:pb-[50px] [&>svg]:pl-[1px]" dangerouslySetInnerHTML={{ __html: processSVG(selectedCircuit.schematic_svg) }} />
                         ) : (
                           <img src={selectedCircuit.images.schematics?.easy} alt="Schematic" className="max-h-[500px] object-contain" />
                         )}
                       </div>
                       
                       {/* Giải thích */}
                       <div className="bg-blue-50 border border-blue-100 rounded-xl p-6">
                         <h3 className="font-bold text-blue-800 text-lg mb-2">Nguyên lý hoạt động tổng thể</h3>
                         <p className="text-blue-900 leading-relaxed text-sm">
                           {selectedCircuit.schematic_explanation || selectedCircuit.description}
                         </p>
                       </div>
                       
                       {/* Danh sách linh kiện */}
                       <div>
                         <h3 className="font-bold text-slate-800 text-lg mb-4 flex items-center gap-2">
                            <Cpu className="w-5 h-5 text-slate-400" />
                            Phân tích từng linh kiện trên sơ đồ
                         </h3>
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           {selectedCircuit.components.map(c => (
                             <div key={c.id} className="flex gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-blue-300 transition-colors">
                               <div className="w-16 h-16 shrink-0 bg-slate-50 rounded-lg border border-slate-100 flex items-center justify-center p-2 text-slate-400">
                                 {c.symbol_svg ? (
                                   <div dangerouslySetInnerHTML={{ __html: c.symbol_svg }} className="w-full h-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full" />
                                 ) : (
                                   <Cpu className="w-8 h-8" />
                                 )}
                               </div>
                               <div>
                                 <div className="flex items-center gap-2 mb-1">
                                   <span className="bg-blue-100 text-blue-700 text-[10px] w-5 h-5 flex items-center justify-center font-bold rounded-full">
                                     {c.number || 0}
                                   </span>
                                   <h4 className="font-bold text-slate-800 text-sm">{c.name}</h4>
                                 </div>
                                 <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed mt-1">{c.function}</p>
                               </div>
                             </div>
                           ))}
                         </div>
                       </div>
                    </div>
                  </div>
                </div>,
                document.body
              )}

            </section>
          </div>
        )}
        </>
        )}

        {appMode === 'theory' && (
          <div className="w-full max-w-4xl mx-auto space-y-6 overflow-auto pb-20 lg:pb-0 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {!theoryData ? (
              <div className="text-center py-24 bg-white border border-slate-200 rounded-3xl border-dashed shadow-sm">
                <BookOpen className="w-16 h-16 text-emerald-300 mx-auto mb-4" />
                <h3 className="text-2xl font-bold text-slate-800 mb-2">Thư viện Lý thuyết chuyên sâu</h3>
                <p className="text-slate-500 text-lg max-w-md mx-auto">
                  Tìm kiếm bất kỳ khái niệm, linh kiện hoặc định luật điện tử nào để nhận giải thích chi tiết kèm hướng dẫn tính toán.
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-3xl shadow-xl overflow-hidden border border-slate-200">
                {theoryData.real_image && (
                  <div className="w-full h-64 sm:h-80 relative bg-slate-900 group">
                    <img 
                      src={theoryData.real_image} 
                      alt={theoryData.title} 
                      className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity duration-500" 
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/40 to-transparent"></div>
                    <div className="absolute bottom-0 left-0 p-8 w-full">
                      <span className="bg-emerald-500 text-white px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase mb-3 inline-block shadow-lg">Khái niệm cốt lõi</span>
                      <h2 className="text-4xl font-extrabold text-white drop-shadow-lg leading-tight">{theoryData.title}</h2>
                    </div>
                  </div>
                )}
                
                <div className="p-8 space-y-8">
                  {/* Định nghĩa */}
                  <div className="flex gap-4">
                    <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center justify-center shrink-0">
                      <Info className="w-6 h-6 text-emerald-600" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-800 mb-2">Định nghĩa</h3>
                      <p className="text-slate-600 leading-relaxed text-[15px]">{theoryData.definition}</p>
                    </div>
                  </div>

                  <hr className="border-slate-100" />

                  {/* Tính toán & Công thức */}
                  <div className="flex gap-4">
                    <div className="w-12 h-12 bg-purple-100 rounded-2xl flex items-center justify-center shrink-0">
                      <Activity className="w-6 h-6 text-purple-600" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-slate-800 mb-3">Công thức & Tính toán</h3>
                      {theoryData.formula && (
                        <div className="bg-slate-900 rounded-xl p-4 mb-4 text-center">
                          <code className="text-emerald-400 font-mono text-xl md:text-2xl font-bold tracking-wider">{theoryData.formula}</code>
                        </div>
                      )}
                      {theoryData.calculation_guide && (
                        <p className="text-slate-600 leading-relaxed text-[15px] whitespace-pre-line bg-slate-50 p-4 rounded-xl border border-slate-100">
                          {theoryData.calculation_guide}
                        </p>
                      )}
                    </div>
                  </div>

                  <hr className="border-slate-100" />

                  {/* Phân loại */}
                  {theoryData.types && theoryData.types.length > 0 && (
                    <div className="flex gap-4">
                      <div className="w-12 h-12 bg-amber-100 rounded-2xl flex items-center justify-center shrink-0">
                        <LayoutGrid className="w-6 h-6 text-amber-600" />
                      </div>
                      <div className="flex-1">
                        <h3 className="text-lg font-bold text-slate-800 mb-4">Các loại phổ biến</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {theoryData.types.map((type, idx) => (
                            <div key={idx} className="bg-slate-50 border border-slate-200 rounded-xl p-4 hover:border-amber-300 transition-colors">
                              <h4 className="font-bold text-slate-800 text-sm mb-1">{type.name}</h4>
                              <p className="text-sm text-slate-500 leading-relaxed">{type.desc}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {theoryData.applications && theoryData.applications.length > 0 && (
                    <>
                      <hr className="border-slate-100" />
                      {/* Ứng dụng */}
                      <div className="flex gap-4">
                        <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center justify-center shrink-0">
                          <Lightbulb className="w-6 h-6 text-blue-600" />
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-slate-800 mb-3">Ứng dụng thực tế</h3>
                          <ul className="space-y-2">
                            {theoryData.applications.map((app, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <CheckCircle2 className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
                                <span className="text-slate-600 leading-relaxed">{app}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {appMode === 'chat' && (
          <div className="flex-1 flex flex-col max-w-4xl mx-auto w-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden h-full">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2 text-slate-700">
                <MessageSquare className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold">Trợ lý AI Hàng ngày</h3>
              </div>
              <div className="text-xs text-slate-400">Sẵn sàng nhận lệnh bằng ngôn ngữ tự nhiên</div>
            </div>
            
            <div className="flex-1 p-6 overflow-y-auto space-y-4">
              {chatHistory.map((msg, idx) => (
                <div key={idx} className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.role === 'model' && (
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0 mt-1">
                      <Zap className="w-4 h-4 text-blue-600" />
                    </div>
                  )}
                  <div className={`px-4 py-3 rounded-2xl max-w-[80%] ${msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-800'}`}>
                    {editingMsgId === msg.id && msg.role === 'model' && msg.id ? (
                      <div className="w-full flex flex-col gap-2">
                        <textarea 
                           className="w-full h-32 p-3 text-sm rounded bg-white border border-blue-200 focus:ring-2 outline-none resize-none"
                           value={editContent}
                           onChange={e => setEditContent(e.target.value)}
                        />
                        <div className="flex gap-2 justify-end">
                          <button onClick={() => setEditingMsgId(null)} className="px-3 py-1 bg-slate-200 text-slate-700 rounded text-xs font-bold hover:bg-slate-300">Hủy</button>
                          <button onClick={() => handleEditSubmit(msg.id!)} className="px-3 py-1 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700">Lưu & Đóng Góp</button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm leading-relaxed whitespace-pre-wrap markdown-body [&>ul]:list-disc [&>ul]:pl-4 [&>ol]:list-decimal [&>ol]:pl-4 [&_strong]:font-bold">
                        <Markdown remarkPlugins={[remarkGfm]}>{msg.text}</Markdown>
                      </div>
                    )}
                    
                    {msg.role === 'model' && msg.id && editingMsgId !== msg.id && (
                      <div className="mt-3 pt-3 border-t border-slate-200 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <button onClick={() => handleRate(msg, 1)} title="Thấy hữu ích" className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-green-600 transition flex items-center gap-1">
                            <ThumbsUp className="w-3.5 h-3.5" /> <span className="text-[10px] font-bold">{msg.rating && msg.rating > 0 ? msg.rating : ''}</span>
                          </button>
                          <button onClick={() => handleRate(msg, -1)} title="Chưa chính xác" className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-red-500 transition flex items-center gap-1">
                            <ThumbsDown className="w-3.5 h-3.5" /> <span className="text-[10px] font-bold">{msg.rating && msg.rating < 0 ? msg.rating : ''}</span>
                          </button>
                          <button onClick={() => { setEditingMsgId(msg.id!); setEditContent(msg.text); }} title="Sửa nội dung" className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-blue-500 transition">
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          {msg.isFromCache && <span className="text-[10px] text-slate-500 italic flex items-center gap-1"><Zap className="w-3 h-3 text-amber-500" /> Tốc độ (Cached)</span>}
                          {msg.isPlaybook && <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Playbook</span>}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {isChatting && (
                <div className="flex gap-4 justify-start animate-pulse">
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                  </div>
                  <div className="px-4 py-3 rounded-2xl bg-slate-100 text-slate-800">
                    <div className="flex gap-1.5 items-center h-5">
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-400"></div>
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-400"></div>
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-400"></div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            
            <div className="p-4 border-t border-slate-100 bg-white">
              <div className="relative flex items-center h-12 w-full">
                <input 
                  type="text" 
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={handleChatKeyDown}
                  placeholder="Hỏi tôi bất cứ điều gì (Ví dụ: Thời tiết, code, giải trí...)"
                  className="w-full h-full pl-4 pr-12 bg-slate-100 border border-transparent rounded-full text-sm focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100 transition-all outline-none"
                />
                <button 
                  onClick={() => handleChatKeyDown({ key: 'Enter', preventDefault: () => {} } as React.KeyboardEvent<HTMLInputElement>)}
                  disabled={isChatting || chatInput.trim() === ""}
                  className="absolute right-2 w-8 h-8 flex items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:bg-slate-300 disabled:text-slate-500 transition-colors"
                >
                  <Send className="w-4 h-4 ml-0.5" />
                </button>
              </div>
            </div>
          </div>
        )}

      </main>

      {/* Footer Status Bar */}
      <footer className="h-8 bg-white border-t border-slate-200 px-6 flex items-center justify-between shrink-0 z-10 relative">
        <div className="flex items-center gap-4">
          <span className="text-[10px] font-bold text-green-600 flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div> System Health: Nominal
          </span>
          <span className="text-[10px] font-medium text-slate-400 hidden sm:inline">| Layout Server: Localhost</span>
        </div>
        <div className="text-[10px] font-bold text-slate-400">
          © 2026 MicroLingo AI Education
        </div>
      </footer>
    </div>
  );
}

