export interface EmergencyProfile {
  pilgrimName: string;
  nationality: string;
  hotelName: string;
  district: string;
  groupCode: string;
  guideName: string;
  guidePhone: string;
  bloodType?: string;
}

export const DEFAULT_EMERGENCY_PROFILE: EmergencyProfile = {
  pilgrimName: "",
  nationality: "TR",
  hotelName: "",
  district: "",
  groupCode: "",
  guideName: "",
  guidePhone: "",
  bloodType: "",
};

export function isValidEmergencyProfile(profile: EmergencyProfile): boolean {
  return Boolean(
    profile.hotelName.trim() || profile.guidePhone.trim() || profile.groupCode.trim()
  );
}

export function buildEmergencyPayload(profile: EmergencyProfile): string {
  const lines: string[] = ["RAFIQ EMERGENCY CARD / بطاقة تائه"];
  if (profile.pilgrimName.trim()) {
    lines.push(`Name / الاسم: ${profile.pilgrimName.trim()}`);
  }
  if (profile.nationality.trim()) {
    lines.push(`Nationality / الجنسية: ${profile.nationality.trim()}`);
  }
  if (profile.hotelName.trim()) {
    lines.push(`Hotel / الفندق: ${profile.hotelName.trim()}`);
  }
  if (profile.district.trim()) {
    lines.push(`District / المنطقة: ${profile.district.trim()}`);
  }
  if (profile.groupCode.trim()) {
    lines.push(`Group / الحملة: ${profile.groupCode.trim()}`);
  }
  if (profile.guideName.trim()) {
    lines.push(`Guide / المرشد: ${profile.guideName.trim()}`);
  }
  if (profile.guidePhone.trim()) {
    lines.push(`Phone / الهاتف: ${profile.guidePhone.trim()}`);
  }
  if (profile.bloodType?.trim()) {
    lines.push(`Blood / فصيلة الدم: ${profile.bloodType.trim()}`);
  }
  lines.push("Saudi Emergency: 911 | Red Crescent: 997 | Hajj Care: 1966");
  return lines.join("\n");
}

export function buildEmergencySpeechArabic(profile: EmergencyProfile): string {
  const parts: string[] = ["السلام عليكم، من فضلك ساعدني، أنا تائه."];
  if (profile.pilgrimName.trim()) {
    parts.push(`اسمي ${profile.pilgrimName.trim()}.`);
  }
  if (profile.hotelName.trim()) {
    parts.push(`أقيم في فندق ${profile.hotelName.trim()}`);
    if (profile.district.trim()) {
      parts.push(`في منطقة ${profile.district.trim()}.`);
    }
  }
  if (profile.groupCode.trim()) {
    parts.push(`رقم مجموعتي ${profile.groupCode.trim()}.`);
  }
  if (profile.guidePhone.trim()) {
    parts.push("أرجو الاتصال بمرشدي الظاهر رقمه على الشاشة.");
  }
  return parts.join(" ");
}
