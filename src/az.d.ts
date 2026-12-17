declare module 'az' {
  export type Parse = {
    word: string;
    tag: {
      POS?: string; CAse?: string; NMbr?: string; GNdr?: string;
      Name?: boolean; Surn?: boolean; Geox?: boolean; Abbr?: boolean;
    };
    normalize(): Parse | null;
    inflect(features: { CAse?: string; NMbr?: string }): Parse | null;
  };
  interface Morphology {
    init(callback: (error?: unknown) => void): void;
    (word: string, config?: { stutter: number; typos: number }): Parse[];
  }
  const Az: { Morph: Morphology };
  export default Az;
}
