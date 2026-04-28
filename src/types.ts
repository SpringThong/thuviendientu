export type ComponentData = {
  id: string;
  number?: number;
  name: string;
  symbol_svg?: string;
  function: string;
  how_it_works: string;
  real_image: string;
  calculation_guide?: string;
  testing_guide: {
    vom_mode: string;
    steps: string[];
    symptoms_of_failure: string[];
  };
};

export type CircuitData = {
  id: string;
  name: string;
  level: "Cơ bản" | "Trung bình" | "Nâng cao";
  description: string;
  schematic_svg?: string;
  schematic_explanation?: string;
  applications: string[];
  images: {
    schematics: {
      easy: string;
      medium: string;
      hard: string;
    };
    altium_pcb: string;
  };
  altium_tips: string[];
  components: ComponentData[];
};

export type TheoryData = {
  title: string;
  definition: string;
  formula: string;
  calculation_guide: string;
  types: { name: string; desc: string }[];
  applications: string[];
  real_image: string;
};
