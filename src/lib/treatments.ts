export const OTHER_TREATMENT_VALUE = "__OTHER__";
export const OTHER_TREATMENT_LABEL = "Other / Not Sure";

export interface StarterTreatment {
  name: string;
  startingPrice: number;
  priceLabel: string;
}

const DENTAL_STARTERS: StarterTreatment[] = [
  { name: "Consultation", startingPrice: 200, priceLabel: "₹200" },
  { name: "Teeth Cleaning & Scaling", startingPrice: 700, priceLabel: "₹700+" },
  { name: "Filling", startingPrice: 600, priceLabel: "₹600+" },
  { name: "Root Canal (RCT)", startingPrice: 2500, priceLabel: "₹2,500+" },
  { name: "Crown & Bridge", startingPrice: 1500, priceLabel: "₹1,500-7,000" },
  { name: "Braces", startingPrice: 25000, priceLabel: "₹25,000-65,000" },
  { name: "Clear Aligners", startingPrice: 120000, priceLabel: "₹1,20,000-1,80,000" },
  { name: "Dental Implant", startingPrice: 30000, priceLabel: "₹30,000-65,000" },
  { name: "Extraction", startingPrice: 500, priceLabel: "₹500+" },
  { name: "Kids Dentistry", startingPrice: 0, priceLabel: "" },
  { name: "Online Consultation", startingPrice: 500, priceLabel: "₹500" },
];

const SKIN_STARTERS: StarterTreatment[] = [
  { name: "Dermatology Consultation", startingPrice: 500, priceLabel: "₹500" },
  { name: "Acne Treatment", startingPrice: 1000, priceLabel: "₹1,000+" },
  { name: "Chemical Peel", startingPrice: 2000, priceLabel: "₹2,000+" },
  { name: "Laser Hair Reduction", startingPrice: 2500, priceLabel: "₹2,500+" },
  { name: "Skin Allergy Check", startingPrice: 600, priceLabel: "₹600+" },
  { name: "Online Consultation", startingPrice: 500, priceLabel: "₹500" },
];

const PHYSIO_STARTERS: StarterTreatment[] = [
  { name: "Initial Assessment", startingPrice: 500, priceLabel: "₹500" },
  { name: "Physiotherapy Session", startingPrice: 600, priceLabel: "₹600+" },
  { name: "Sports Injury Rehab", startingPrice: 800, priceLabel: "₹800+" },
  { name: "Electrotherapy", startingPrice: 400, priceLabel: "₹400+" },
  { name: "Post-Surgery Rehab", startingPrice: 900, priceLabel: "₹900+" },
];

const GENERAL_STARTERS: StarterTreatment[] = [
  { name: "General Consultation", startingPrice: 300, priceLabel: "₹300" },
  { name: "Follow-up Visit", startingPrice: 200, priceLabel: "₹200" },
  { name: "Health Checkup", startingPrice: 1000, priceLabel: "₹1,000+" },
  { name: "Vaccination", startingPrice: 500, priceLabel: "₹500+" },
  { name: "Online Consultation", startingPrice: 300, priceLabel: "₹300" },
];

export function getStarterTreatments(clinicType?: string | null): StarterTreatment[] {
  const key = clinicType?.trim().toLowerCase();
  if (key === "dental") return DENTAL_STARTERS;
  if (key === "skin") return SKIN_STARTERS;
  if (key === "physio") return PHYSIO_STARTERS;
  if (key === "general") return GENERAL_STARTERS;
  return [];
}

export function formatTreatmentOptionLabel(t: {
  name: string;
  priceLabel?: string | null;
  startingPrice?: number | null;
}): string {
  const label = t.priceLabel?.trim();
  if (label) return `${t.name} — ${label}`;
  if (typeof t.startingPrice === "number" && t.startingPrice > 0) {
    return `${t.name} — ₹${t.startingPrice.toLocaleString("en-IN")}`;
  }
  return t.name;
}
