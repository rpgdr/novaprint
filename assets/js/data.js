/* =========================================================
   NovaPrint — data.js: initial catalogue (4 categories, 8 products)
   Used once by store.js to fill the browser storage on first visit. Price is in Toman.
   ========================================================= */
window.CATEGORIES = [
  { id: "figurines",  icon: "bi-person-arms-up", image: "assets/img/cat-figurines.jpg" },
  { id: "decor",      icon: "bi-flower1",        image: "assets/img/cat-decor.jpg" },
  { id: "gaming",     icon: "bi-controller",     image: "assets/img/cat-gaming.jpg" },
  { id: "industrial", icon: "bi-gear-wide-connected", image: "assets/img/cat-industrial.jpg" }
];

window.PRODUCTS = [
  {
    id: "dragon-articulated", category: "figurines", price: 1850000, badge: "best",
    image: "assets/img/p-dragon.jpg", material: "Silk PLA", size: "38 cm", time: { fa: "۳ روز", en: "3 days" },
    name: { fa: "اژدهای مفصل‌دار کهکشانی", en: "Galaxy Articulated Dragon" },
    desc: { fa: "اژدهای کاملاً متحرک با فیلامنت ابریشمی دو رنگ؛ هر مفصل بدون نیاز به مونتاژ چاپ می‌شود.", en: "Fully posable dragon in dual-colour silk filament; every joint is printed in place, no assembly needed." }
  },
  {
    id: "astronaut-moon", category: "figurines", price: 540000, badge: "new",
    image: "assets/img/p-astronaut.jpg", material: "PLA+", size: "14 cm", time: { fa: "۲ روز", en: "2 days" },
    name: { fa: "فیگور فضانورد روی ماه", en: "Astronaut on the Moon Figurine" },
    desc: { fa: "فیگور دکوری فضانورد کوچک با پایه ماه پر از جزئیات؛ مناسب میز کار و هدیه.", en: "A cute astronaut sitting on a detailed moon base — perfect for your desk or as a gift." }
  },
  {
    id: "geo-lamp", category: "decor", price: 1290000,
    image: "assets/img/p-lamp.jpg", material: "PLA Matte", size: "28 cm", time: { fa: "۲ روز", en: "2 days" },
    name: { fa: "آباژور هندسی لوپلی", en: "Low-Poly Geometric Lamp" },
    desc: { fa: "آباژور رومیزی با طراحی چندوجهی و نور گرم؛ همراه با لامپ LED کم‌مصرف.", en: "Faceted table lamp with a warm glow; ships with an energy-saving LED bulb." }
  },
  {
    id: "honeycomb-planter", category: "decor", price: 380000,
    image: "assets/img/p-planter.jpg", material: "PETG", size: "12 cm", time: { fa: "۱ روز", en: "1 day" },
    name: { fa: "گلدان لانه‌زنبوری", en: "Honeycomb Planter" },
    desc: { fa: "گلدان شش‌ضلعی مقاوم در برابر آب با زهکش داخلی؛ مناسب کاکتوس و ساکولنت.", en: "Water-resistant hexagonal pot with hidden drainage — ideal for cacti and succulents." }
  },
  {
    id: "headphone-stand", category: "gaming", price: 690000, badge: "best",
    image: "assets/img/p-headphone.jpg", material: "PLA Matte", size: "26 cm", time: { fa: "۲ روز", en: "2 days" },
    name: { fa: "پایه هدفون موجی", en: "Wave Headphone Stand" },
    desc: { fa: "استند هدفون با فرم موجی و کف ضدلغزش؛ مناسب انواع هدفون روگوشی.", en: "Wave-shaped headphone stand with an anti-slip base, fits all over-ear headphones." }
  },
  {
    id: "dice-tower", category: "gaming", price: 1150000, badge: "new",
    image: "assets/img/p-dicetower.jpg", material: "PLA", size: "22 cm", time: { fa: "۳ روز", en: "3 days" },
    name: { fa: "برج تاس قلعه گوتیک", en: "Gothic Castle Dice Tower" },
    desc: { fa: "برج تاس برای بازی‌های رومیزی با جزئیات معماری گوتیک و سینی جمع‌آوری تاس.", en: "Tabletop RPG dice tower with gothic architectural detail and a built-in dice tray." }
  },
  {
    id: "desk-organizer", category: "decor", price: 470000,
    image: "assets/img/p-organizer.jpg", material: "PLA", size: "20 × 9 cm", time: { fa: "۱ روز", en: "1 day" },
    name: { fa: "نظم‌دهنده رومیزی پارامتریک", en: "Parametric Desk Organizer" },
    desc: { fa: "جامدادی، جای موبایل و سینی وسایل در یک قطعه؛ میز کارتان را مرتب کنید.", en: "Pen holder, phone stand and tray in one piece to keep your desk tidy." }
  },
  {
    id: "robot-joint-kit", category: "industrial", price: 2400000,
    image: "assets/img/p-robotjoint.jpg", material: "Nylon CF", size: "Kit · 6 pcs", time: { fa: "۴ روز", en: "4 days" },
    name: { fa: "کیت مفصل بازوی رباتیک", en: "Robotic Arm Joint Kit" },
    desc: { fa: "چرخ‌دنده، پولی و براکت مفصل با نایلون کربنی؛ مقاوم و سبک برای پروژه‌های رباتیک.", en: "Gears, pulleys and joint bracket in carbon-fibre nylon — strong and light for robotics projects." }
  }
];
