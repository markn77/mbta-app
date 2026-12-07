// "5a", "12p", "11p", "12a" style labels for hours 0-23.
export function hourLabel(hour) {
  if (hour === 0) return "12a";
  if (hour === 12) return "12p";
  return hour < 12 ? `${hour}a` : `${hour - 12}p`;
}
