function isImagePrompt(text: string): boolean {
  if (/(explain|analy[sz]e|describe|what is in)\s+(this|the)\s+(pic|picture|image|photo)/i.test(text)) {
    return false;
  }
  return (
    /\b(make|create|generate|draw|paint|render|design|imagine|show)\b.*\b(pic|picture|image|photo|art|artwork|logo|poster|wallpaper|sketch|portrait|illustration)\b/i.test(
      text
    ) ||
    /\b(8k|photorealistic|shallow depth of field|cinematic color grading|bokeh|unreal engine)\b/i.test(text) ||
    /ছবি|আঁক|chobi|tasveer/i.test(text)
  );
}
