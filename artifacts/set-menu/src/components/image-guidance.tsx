import { useLanguage } from "@/lib/i18n";

export function ImageGuidance({ kind = "square" }: { kind?: "square" | "venue" | "package" }) {
  const { language } = useLanguage();
  const dimensions = kind === "venue" ? "1600×900" : kind === "package" ? "1080×1440" : "1080×1080";
  return <p className="text-[11px] leading-relaxed text-muted-foreground" data-no-translate>
    {language === "en"
      ? `Recommended dimensions: ${dimensions} pixels. Maximum file size: 5 MB. Images keep their original proportions without cropping.`
      : `الأبعاد الموصى بها: ${dimensions} بكسل، بحجم لا يتجاوز 5 ميجابايت. تُحفظ نسبة أبعاد الصورة الأصلية دون اقتصاص.`}
  </p>;
}
