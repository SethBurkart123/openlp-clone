export interface ThemeSummary {
  id: string;
  name: string;
}

export interface ThemeGradient {
  type: "linear" | "radial";
  colors: string[];
  angle?: number;
}

export interface ThemeDetail extends ThemeSummary {
  backgroundType: "solid" | "gradient" | "image";
  backgroundColor?: string;
  backgroundGradient?: ThemeGradient;
  backgroundImage?: string;
  fontFamily: string;
  fontSize: number;
  fontColor: string;
  textAlign: "left" | "center" | "right";
  isDefault: boolean;
}
