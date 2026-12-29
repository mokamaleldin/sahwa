export interface TurkishUniversity {
  ar: string;
  tr: string;
}

export const TURKISH_UNIVERSITIES: TurkishUniversity[];
export const TURKISH_UNIVERSITY_NAMES: string[];
export function isValidTurkishUniversity(value: string): boolean;
