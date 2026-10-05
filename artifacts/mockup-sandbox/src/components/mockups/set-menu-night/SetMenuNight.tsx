import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  ChevronDown,
  Coffee,
  Heart,
  Home,
  MapPin,
  Moon,
  Search,
  SlidersHorizontal,
  Star,
  UtensilsCrossed,
  X,
} from "lucide-react";
import "./set-menu-night.css";

type Meal = { title: string; price: number; detail: string; image?: boolean; art?: string };
type Venue = {
  id: number;
  name: string;
  city: string;
  district: string;
  kind: "مطعم" | "مقهى";
  rating: number;
  ratingCount: string;
  description: string;
  tags: string[];
  meals: Meal[];
};

const venues: Venue[] = [
  {
    id: 11, name: "دار نورة", city: "الرياض", district: "حي النخيل", kind: "مطعم", rating: 4.8, ratingCount: "٢١٤",
    description: "سفرة نجدية طويلة، ومذاق يليق بآخر النهار.",
    tags: ["سعودي", "جلسات خارجية"],
    meals: [
      { title: "كبسة الدار", price: 89, detail: "دجاج على الفحم · رز حساوي", image: true },
      { title: "سفرة المشاركة", price: 125, detail: "ثلاثة أطباق للمائدة", art: "wine" },
      { title: "عشاء نجد", price: 98, detail: "لحم حري · قرصان", art: "clay" },
    ],
  },
  {
    id: 12, name: "ورد وسماق", city: "الرياض", district: "حي السفارات", kind: "مطعم", rating: 4.7, ratingCount: "٩٦",
    description: "مطبخ شامي يلتقي بكرم الضيافة المحلية.",
    tags: ["شامي", "مشاركة"],
    meals: [
      { title: "سفرة الشام", price: 86, detail: "مقبلات · مشاوي مشكلة", image: true },
      { title: "محمّرة ولبنة", price: 43, detail: "خبز تنور طازج", art: "clay" },
      { title: "عشاء البيت", price: 98, detail: "اختيار الشيف", art: "wine" },
    ],
  },
  {
    id: 13, name: "مائدة نجد", city: "الرياض", district: "العليا", kind: "مطعم", rating: 4.6, ratingCount: "١٣٨",
    description: "وصفات بيتية بمكونات من مزارع المنطقة.",
    tags: ["خليجي", "موسمي"],
    meals: [
      { title: "غداء الموسم", price: 95, detail: "طبق اليوم · شوربة", image: true },
      { title: "فطور نجد", price: 64, detail: "تمر وخبز تنور", art: "wine" },
      { title: "صحن الحسا", price: 78, detail: "نكهات محلية", art: "clay" },
    ],
  },
  {
    id: 21, name: "بيت البن", city: "جدة", district: "الروضة", kind: "مقهى", rating: 4.8, ratingCount: "١٨٧",
    description: "قهوة مختصة ومخبوزات من الفرن كل مساء.",
    tags: ["قهوة مختصة", "مخبوزات"],
    meals: [
      { title: "قهوة المساء", price: 34, detail: "مشروبان · حلوى اليوم", image: true },
      { title: "كيكة الزعفران", price: 29, detail: "تخبز كل صباح", art: "clay" },
      { title: "قهوة اليوم", price: 18, detail: "محصول إثيوبي", art: "wine" },
    ],
  },
  {
    id: 22, name: "سفرة البحر", city: "جدة", district: "الشاطئ", kind: "مطعم", rating: 4.7, ratingCount: "١٦٢",
    description: "صيد اليوم على الفحم، على مرمى من البحر.",
    tags: ["بحري", "غروب"],
    meals: [
      { title: "سمك اليوم", price: 116, detail: "حسب صيد الصباح", image: true },
      { title: "سفرة الساحل", price: 148, detail: "للشخصين · رز صيادية", art: "clay" },
      { title: "روبيان فحم", price: 102, detail: "ليمون أسود", art: "wine" },
    ],
  },
  {
    id: 31, name: "مرفأ", city: "الخبر", district: "الكورنيش", kind: "مقهى", rating: 4.5, ratingCount: "٧٣",
    description: "قهوة على البحر، وحلوى تُعدّ في المكان.",
    tags: ["مقهى", "واجهة بحرية"],
    meals: [
      { title: "قهوة وترفل", price: 39, detail: "حلوى داكنة · أمريكانو", image: true },
      { title: "لاتيه زعفران", price: 27, detail: "حليب طازج", art: "wine" },
      { title: "حلوى المساء", price: 31, detail: "تشكيلة صغيرة", art: "clay" },
    ],
  },
  {
    id: 41, name: "تكية الطريف", city: "الدرعية", district: "حي الطريف", kind: "مطعم", rating: 4.9, ratingCount: "٨٢",
    description: "أطباق من المنطقة، على شرفة تطلّ على التاريخ.",
    tags: ["نجدي", "جلسة المساء"],
    meals: [
      { title: "سفرة الدرعية", price: 112, detail: "لحم حري · جريش", image: true },
      { title: "عشاء الطريف", price: 94, detail: "أطباق موسمية", art: "wine" },
      { title: "كبسة الوادي", price: 88, detail: "رز حساوي · دقوس", art: "clay" },
    ],
  },
];

const cities = ["الرياض", "جدة", "الخبر", "الدرعية"];
const mealFilters = ["الكل", "فطور", "غداء", "عشاء"];
const mealMatches: Record<string, string[]> = {
  "الكل": [],
  "فطور": ["فطور", "صباح"],
  "غداء": ["غداء", "كبسة", "سفرة"],
  "عشاء": ["عشاء", "مساء", "سفرة", "قهوة"],
};

export default function SetMenuNight() {
  const [city, setCity] = useState("الرياض");
  const [cityOpen, setCityOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [mealFilter, setMealFilter] = useState("الكل");
  const [sortHighest, setSortHighest] = useState(false);
  const [favorites, setFavorites] = useState<number[]>([12]);
  const [activeTab, setActiveTab] = useState<"مطاعم" | "مقاهي" | "المفضلة" | "الرئيسية">("مطاعم");
  const [selectedMeal, setSelectedMeal] = useState<{ meal: Meal; venue: Venue } | null>(null);

  const currentVenue = venues.find((venue) => venue.city === city && venue.kind === "مطعم") ?? venues.find((venue) => venue.city === city) ?? venues[0];
  const spotlightMeal = currentVenue.meals[0];
  const visibleVenues = useMemo(() => {
    let result = venues.filter((venue) => venue.city === city);
    if (activeTab === "مقاهي") result = result.filter((venue) => venue.kind === "مقهى");
    else result = result.filter((venue) => venue.kind === "مطعم");
    if (activeTab === "المفضلة") result = venues.filter((venue) => venue.city === city && favorites.includes(venue.id));
    const normalizedQuery = query.trim();
    if (normalizedQuery) {
      result = result.filter((venue) =>
        `${venue.name} ${venue.city} ${venue.district} ${venue.description} ${venue.tags.join(" ")} ${venue.meals.map((meal) => meal.title).join(" ")}`.includes(normalizedQuery),
      );
    }
    if (mealFilter !== "الكل") {
      const keywords = mealMatches[mealFilter] ?? [];
      result = result.filter((venue) => venue.meals.some((meal) => keywords.some((keyword) => meal.title.includes(keyword))));
    }
    return sortHighest ? [...result].sort((first, second) => second.rating - first.rating) : result;
  }, [activeTab, city, favorites, mealFilter, query, sortHighest]);

  const toggleFavorite = (id: number) => {
    setFavorites((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  const resetFilters = () => {
    setQuery("");
    setMealFilter("الكل");
  };

  const showMeal = (venue: Venue, meal: Meal) => setSelectedMeal({ venue, meal });

  return (
    <main className="night" dir="rtl">
      <div className="night-page">
        <header className="night-header">
          <div className="night-topline">
            <div className="night-brand">
              <span className="night-brand-icon"><UtensilsCrossed size={16} /></span>
              <span className="night-brand-name">سِت منيو</span>
              <span className="night-brand-note">دليل الموائد</span>
            </div>
            <div className="night-city-wrap">
              <button className="night-city-button" onClick={() => setCityOpen((open) => !open)} aria-expanded={cityOpen}>
                <MapPin size={14} /><span>{city}</span><ChevronDown size={12} />
              </button>
              {cityOpen && <div className="night-city-menu">
                <span>اختر المدينة</span>
                {cities.map((item) => <button key={item} onClick={() => { setCity(item); setCityOpen(false); }}>
                  {item}{city === item && <Check size={14} />}
                </button>)}
              </div>}
            </div>
          </div>
          <div className="night-intro">
            <div><span className="night-intro-kicker">الليلة، في {city}</span><h1>طاولة تستاهل السهرة.</h1></div>
            <span className="night-intro-aside">أماكن وموائد مختارة</span>
          </div>
        </header>

        <section className="night-hero" aria-label="اقتراح الليلة">
          <img className="night-hero-photo" src="/__mockup/images/setmenu-vibe-mezze.jpg" alt={`طبق ${spotlightMeal.title}`} />
          <div className="night-hero-top">
            <span className="night-tonight-label"><span /> اقتراح الليلة</span>
            <span className="night-hero-rating"><Star size={12} fill="currentColor" />{currentVenue.rating.toFixed(1)}</span>
          </div>
          <div className="night-hero-copy">
            <span className="night-hero-overline">من مطبخ {currentVenue.name}</span>
            <div className="night-hero-title">
              <h2>{spotlightMeal.title}</h2>
              <span className="night-hero-price">يبدأ من<strong>{spotlightMeal.price} ر.س</strong></span>
            </div>
            <p className="night-hero-desc">{spotlightMeal.detail} · {currentVenue.district}</p>
            <div className="night-hero-actions">
              <button className="night-hero-cta" onClick={() => showMeal(currentVenue, spotlightMeal)}>استكشف المائدة <ArrowLeft size={13} /></button>
              <button className="night-hero-secondary" onClick={() => toggleFavorite(currentVenue.id)} aria-label={favorites.includes(currentVenue.id) ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}>
                <Heart size={14} fill={favorites.includes(currentVenue.id) ? "currentColor" : "none"} />{favorites.includes(currentVenue.id) ? "محفوظة" : "احفظها"}
              </button>
            </div>
          </div>
        </section>

        <div className="night-search-wrap">
          <label className="night-search">
            <Search size={16} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باسم المكان، الحي، أو الطبق" aria-label="البحث عن مطعم أو طبق" />
            {query && <button type="button" onClick={() => setQuery("")} aria-label="مسح البحث"><X size={14} /></button>}
          </label>
        </div>

        <section className="night-body">
          <div className="night-filter-heading">
            <span className="night-eyebrow">خطط للمساء</span>
            <span className="night-filter-label"><SlidersHorizontal size={13} /> وقت الزيارة</span>
          </div>
          <div className="night-meal-tabs" role="group" aria-label="فلترة حسب موعد الوجبة">
            {mealFilters.map((item) => <button className={mealFilter === item ? "is-active" : ""} key={item} onClick={() => setMealFilter(item)}>{item}</button>)}
          </div>

          <div className="night-results-head">
            <div>
              <span className="night-eyebrow">{activeTab === "المفضلة" ? "أماكنك المحفوظة" : `أماكن مختارة · ${city}`}</span>
              <h2>{activeTab === "مقاهي" ? "قهوة على مهل" : activeTab === "المفضلة" ? "موائدك المفضّلة" : "اختر وجهتك"} <span className="night-count">({visibleVenues.length.toLocaleString("ar")})</span></h2>
            </div>
            <button className="night-sort" onClick={() => setSortHighest((current) => !current)}><ArrowUpDown size={13} />{sortHighest ? "الأعلى تقييماً" : "مختارة لك"}</button>
          </div>

          <div className="night-list">
            {visibleVenues.length ? visibleVenues.map((venue) => (
              <article className="night-venue" key={venue.id}>
                <div className="night-venue-top">
                  <span className="night-venue-monogram">{venue.name.slice(0, 1)}</span>
                  <div className="night-venue-info">
                    <div className="night-venue-title-line"><h3>{venue.name}</h3><span className="night-venue-kind">{venue.kind} · {venue.tags[0]}</span></div>
                    <div className="night-venue-meta"><span>{venue.district}</span><i /><Star size={11} fill="currentColor" /><strong>{venue.rating.toFixed(1)}</strong><span>({venue.ratingCount})</span></div>
                    <p className="night-venue-desc">{venue.description}</p>
                  </div>
                  <button className={`night-like ${favorites.includes(venue.id) ? "is-liked" : ""}`} onClick={() => toggleFavorite(venue.id)} aria-label={favorites.includes(venue.id) ? `إزالة ${venue.name} من المفضلة` : `إضافة ${venue.name} للمفضلة`}>
                    <Heart size={16} fill={favorites.includes(venue.id) ? "currentColor" : "none"} />
                  </button>
                </div>
                <div className="night-meal-row">
                  {venue.meals.map((meal, index) => (
                    <button className="night-meal-card" key={meal.title} onClick={() => showMeal(venue, meal)} aria-label={`${meal.title}، ${meal.price} ريال`}>
                      {meal.image ? <img src="/__mockup/images/setmenu-vibe-mezze.jpg" alt="" style={{ objectPosition: `${22 + index * 24}% center` }} /> : <span className={`night-meal-art ${meal.art === "clay" ? "clay" : meal.art === "wine" ? "sage" : ""}`} />}
                      <span className="night-meal-scrim" />
                      <span className="night-meal-name">{meal.title}</span>
                      <span className="night-meal-price">{meal.price} ر.س</span>
                      <span className="night-meal-detail">{meal.detail}</span>
                    </button>
                  ))}
                </div>
                <div className="night-venue-bottom">
                  <span className="night-open"><i /> مفتوح الآن</span>
                  <span className="night-venue-tags">{venue.tags.join(" · ")}</span>
                  <button className="night-menu-link" onClick={() => showMeal(venue, venue.meals[0])}>قائمة الموائد <ArrowLeft size={12} /></button>
                </div>
              </article>
            )) : (
              <div className="night-empty">
                <Moon size={23} />
                <strong>{activeTab === "المفضلة" ? "لا توجد موائد محفوظة هنا" : `لا توجد نتائج في ${city}`}</strong>
                <span>{activeTab === "المفضلة" ? "احفظ مكاناً لتجده في هذه القائمة." : "جرّب مدينة أخرى أو أزل بعض عوامل التصفية."}</span>
                <button onClick={resetFilters}>مسح البحث والفلاتر</button>
              </div>
            )}
          </div>
        </section>
      </div>

      <nav className="night-nav" aria-label="التنقل الرئيسي">
        {[
          { label: "مطاعم" as const, Icon: UtensilsCrossed },
          { label: "مقاهي" as const, Icon: Coffee },
          { label: "المفضلة" as const, Icon: Heart },
          { label: "الرئيسية" as const, Icon: Home },
        ].map(({ label, Icon }) => <button key={label} className={activeTab === label ? "is-current" : ""} onClick={() => {
          if (label === "الرئيسية") { setActiveTab("مطاعم"); resetFilters(); window.scrollTo({ top: 0, behavior: "smooth" }); }
          else setActiveTab(label);
        }}>
          <span className="night-nav-icon"><Icon size={17} strokeWidth={activeTab === label ? 2.25 : 1.7} /></span>
          <span>{label}</span>
          {label === "المفضلة" && favorites.length > 0 && <b className="night-nav-count">{favorites.length}</b>}
        </button>)}
      </nav>

      {selectedMeal && <div className="night-sheet-backdrop" onClick={() => setSelectedMeal(null)} role="presentation">
        <section className="night-sheet" role="dialog" aria-modal="true" aria-labelledby="night-sheet-title" onClick={(event) => event.stopPropagation()}>
          <div className="night-sheet-handle" />
          <button className="night-sheet-close" onClick={() => setSelectedMeal(null)} aria-label="إغلاق"><X size={15} /></button>
          {selectedMeal.meal.image && <img className="night-sheet-photo" src="/__mockup/images/setmenu-vibe-mezze.jpg" alt="" />}
          <h2 id="night-sheet-title">{selectedMeal.meal.title}</h2>
          <span className="night-sheet-venue">{selectedMeal.venue.name} · {selectedMeal.venue.district}، {selectedMeal.venue.city}</span>
          <p className="night-sheet-detail">{selectedMeal.meal.detail}. مائدة معدّة للمشاركة، بتفاصيلها كما يقدّمها المكان.</p>
          <div className="night-sheet-price"><span>سعر القائمة للفرد</span><strong>{selectedMeal.meal.price} ر.س</strong></div>
          <button className="night-sheet-action" onClick={() => setSelectedMeal(null)}>حسناً، أعود للاكتشاف</button>
        </section>
      </div>}
    </main>
  );
}
