import { useMemo, useState } from "react";
import {
  ArrowDownUp,
  Check,
  ChevronDown,
  Coffee,
  Compass,
  Heart,
  Home,
  MapPin,
  Search,
  SlidersHorizontal,
  Star,
  UtensilsCrossed,
} from "lucide-react";
import "./set-menu-tide.css";

const places = [
  {
    id: 1,
    name: "دار نورة",
    area: "حي النخيل · الرياض",
    rating: "4.8",
    ratings: "٢١٤",
    note: "مائدة نجدية بطابع معاصر",
    tags: ["سعودي", "غداء"],
    tone: "photo",
    meals: [
      { title: "غداء الدار", price: "٨٩ ر.س", detail: "كبسة دجاج · لبن" },
      { title: "صحن المشاركة", price: "١٢٥ ر.س", detail: "نكهات من نجد" },
      { title: "فطور هادئ", price: "٥٨ ر.س", detail: "كل صباح حتى ١١" },
    ],
  },
  {
    id: 2,
    name: "مائدة نجد",
    area: "العليا · الرياض",
    rating: "4.6",
    ratings: "١٣٨",
    note: "وصفات بيتية، على مهل",
    tags: ["خليجي", "فطور"],
    tone: "sage",
    meals: [
      { title: "فطور نجد", price: "٦٤ ر.س", detail: "تمر · خبز تنور" },
      { title: "غداء الموسم", price: "٩٥ ر.س", detail: "طبق يومي متغيّر" },
      { title: "عشاء خفيف", price: "٧٢ ر.س", detail: "مكونات محلية" },
    ],
  },
  {
    id: 3,
    name: "ورد وسماق",
    area: "حي السفارات · الرياض",
    rating: "4.7",
    ratings: "٩٦",
    note: "مطبخ شامي، بلمسة نجدية",
    tags: ["شامي", "عشاء"],
    tone: "clay",
    meals: [
      { title: "صباح الورد", price: "٥٢ ر.س", detail: "مناقيش ومحمّرة" },
      { title: "سفرة الشام", price: "٨٦ ر.س", detail: "اختيارات للمشاركة" },
      { title: "عشاء البيت", price: "٩٨ ر.س", detail: "نكهات على الفحم" },
    ],
  },
];

const mealFilters = ["الكل", "فطور", "غداء", "عشاء"];
const areas = ["الرياض", "جدة", "الخبر", "الدرعية"];

export default function SetMenuTide() {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("الرياض");
  const [areaOpen, setAreaOpen] = useState(false);
  const [filter, setFilter] = useState("الكل");
  const [sort, setSort] = useState<"مختارة لك" | "الأعلى تقييماً">("مختارة لك");
  const [favorites, setFavorites] = useState<number[]>([2]);
  const [activeNav, setActiveNav] = useState("مطاعم");

  const visiblePlaces = useMemo(() => {
    const term = query.trim();
    const matches = places.filter((place) => {
      const textMatch = !term || `${place.name} ${place.area} ${place.note}`.includes(term);
      const mealMatch = filter === "الكل" || place.meals.some((meal) => meal.title.includes(filter));
      return textMatch && mealMatch;
    });
    return sort === "الأعلى تقييماً" ? [...matches].sort((a, b) => Number(b.rating) - Number(a.rating)) : matches;
  }, [filter, query, sort]);

  const toggleFavorite = (id: number) => {
    setFavorites((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  return (
    <main className="tide-app" dir="rtl">
      <div className="tide-page">
        <header className="tide-header">
          <div className="tide-masthead">
            <div className="tide-brand">
              <span className="tide-brand-mark"><UtensilsCrossed size={17} strokeWidth={1.7} /></span>
              <span className="tide-brand-name">سِت منيو</span>
              <span className="tide-brand-divider" />
              <span className="tide-edition">دليل المذاق</span>
            </div>
            <button className="tide-location" onClick={() => setAreaOpen(!areaOpen)} aria-expanded={areaOpen}>
              <MapPin size={14} />
              <span>{area}</span>
              <ChevronDown size={13} className={areaOpen ? "tide-turned" : ""} />
            </button>
          </div>
          <div className="tide-headline-row">
            <div>
              <span className="tide-eyebrow">الرياض، على مهل</span>
              <h1>أين نلتقي اليوم؟</h1>
            </div>
            <span className="tide-date">اكتشف شيئاً جديداً <span>←</span></span>
          </div>
          <label className="tide-search">
            <Search size={17} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="اسم مطعم، حيّ، أو طبق…" aria-label="ابحث عن مطعم" />
            {query && <button onClick={() => setQuery("")} type="button" aria-label="مسح البحث">×</button>}
            {!query && <kbd>⌘ K</kbd>}
          </label>
          {areaOpen && (
            <div className="tide-area-menu">
              <span className="tide-menu-caption">اختر مدينة</span>
              {areas.map((item) => (
                <button key={item} onClick={() => { setArea(item); setAreaOpen(false); }}>
                  {item}<span>{area === item ? <Check size={15} /> : null}</span>
                </button>
              ))}
            </div>
          )}
        </header>

        <section className="tide-discovery">
          <div className="tide-section-kicker"><span>01</span><span>من حولك</span><span className="tide-kicker-line" /></div>
          <div className="tide-filter-row">
            <div className="tide-filter-heading"><SlidersHorizontal size={15} /><span>وقت الزيارة</span></div>
            <div className="tide-filter-chips" role="group" aria-label="فلترة حسب الوجبة">
              {mealFilters.map((item) => (
                <button key={item} className={filter === item ? "is-selected" : ""} onClick={() => setFilter(item)}>{item}</button>
              ))}
            </div>
          </div>
          <div className="tide-results-heading">
            <div>
              <span className="tide-overline">اختيرت بعناية</span>
              <h2>موائد تستحق الزيارة <span>({visiblePlaces.length.toLocaleString("ar")})</span></h2>
            </div>
            <button className="tide-sort" onClick={() => setSort(sort === "مختارة لك" ? "الأعلى تقييماً" : "مختارة لك")}>
              <ArrowDownUp size={13} />{sort}
            </button>
          </div>
          <div className="tide-card-list">
            {visiblePlaces.length ? visiblePlaces.map((place, index) => (
              <article className="tide-card" key={place.id}>
                <div className="tide-card-heading">
                  <div className="tide-restaurant-avatar">{place.name.slice(0, 1)}</div>
                  <div className="tide-card-copy">
                    <div className="tide-name-line"><h3>{place.name}</h3><span className="tide-verified">مختار الدليل</span></div>
                    <p className="tide-meta"><span>{place.area}</span><i /> <Star size={12} fill="currentColor" /> <strong>{place.rating}</strong><span className="tide-review-count">({place.ratings} تقييم)</span></p>
                    <p className="tide-note">{place.note}</p>
                  </div>
                  <button className={`tide-favorite ${favorites.includes(place.id) ? "is-favorite" : ""}`} onClick={() => toggleFavorite(place.id)} aria-label={favorites.includes(place.id) ? "إزالة من المفضلة" : "إضافة للمفضلة"}>
                    <Heart size={17} fill={favorites.includes(place.id) ? "currentColor" : "none"} />
                  </button>
                </div>
                <div className="tide-meals">
                  {place.meals.map((meal, mealIndex) => (
                    <button className={`tide-meal tide-meal-${place.tone} ${mealIndex === 1 && place.tone === "photo" ? "tide-meal-detail" : ""}`} key={meal.title} onClick={() => setActiveNav("مطاعم")}>
                      {place.tone === "photo" && <img src="/__mockup/images/setmenu-vibe-mezze.jpg" alt="" className={`tide-meal-photo photo-${mealIndex}`} />}
                      <span className="tide-meal-shade" />
                      <span className="tide-meal-label">{meal.title}</span>
                      <span className="tide-meal-price">{meal.price}</span>
                      <span className="tide-meal-detail-copy">{meal.detail}</span>
                    </button>
                  ))}
                </div>
                <div className="tide-card-footer">
                  <span><span className="tide-open-dot" /> مفتوح الآن</span>
                  <span className="tide-tags">{place.tags.join(" · ")}</span>
                  <button onClick={() => setActiveNav("مطاعم")}>عرض القائمة <span>←</span></button>
                </div>
                {index === 0 && <span className="tide-editor-pick">اختيار المحرّر</span>}
              </article>
            )) : (
              <div className="tide-empty">
                <Compass size={25} />
                <strong>لم نعثر على ما تبحث عنه</strong>
                <span>جرّب اسماً آخر أو اختر «الكل»</span>
                <button onClick={() => { setQuery(""); setFilter("الكل"); }}>إعادة ضبط البحث</button>
              </div>
            )}
          </div>
        </section>
      </div>
      <nav className="tide-bottom-nav" aria-label="التنقل الرئيسي">
        {[
          { label: "مطاعم", icon: UtensilsCrossed },
          { label: "مقاهي", icon: Coffee },
          { label: "المفضلة", icon: Heart },
          { label: "الرئيسية", icon: Home },
        ].map(({ label, icon: Icon }) => (
          <button key={label} className={activeNav === label ? "is-active" : ""} onClick={() => setActiveNav(label)}>
            <span className="tide-nav-icon"><Icon size={18} strokeWidth={activeNav === label ? 2.2 : 1.7} /></span>
            <span>{label}</span>
            {label === "المفضلة" && favorites.length > 0 && <b>{favorites.length}</b>}
          </button>
        ))}
      </nav>
    </main>
  );
}
