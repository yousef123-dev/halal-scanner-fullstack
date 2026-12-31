/* ============================================================
   Halal Scanner — data
   E-numbers, ingredient rules, video screening rules, library
   ============================================================ */

/* [code, name, status, note, dedupeKey?] */
const E_TABLE = [
  ["E100", "Curcumin (turmeric)", "halal", "Plant colour"],
  ["E101", "Riboflavin (vitamin B2)", "halal", "Usually synthetic or plant"],
  ["E102", "Tartrazine", "halal", "Synthetic yellow colour"],
  ["E104", "Quinoline yellow", "halal", "Synthetic colour"],
  ["E110", "Sunset yellow FCF", "halal", "Synthetic colour"],
  ["E120", "Carmine / Cochineal", "haram", "Made from crushed insects; avoided by most halal authorities", "carmine"],
  ["E122", "Azorubine / Carmoisine", "halal", "Synthetic colour"],
  ["E124", "Ponceau 4R", "halal", "Synthetic colour"],
  ["E127", "Erythrosine", "halal", "Synthetic colour"],
  ["E129", "Allura red", "halal", "Synthetic colour"],
  ["E131", "Patent blue V", "halal", "Synthetic colour"],
  ["E132", "Indigotine", "halal", "Synthetic colour"],
  ["E133", "Brilliant blue FCF", "halal", "Synthetic colour"],
  ["E140", "Chlorophyll", "halal", "Plant colour"],
  ["E141", "Copper chlorophyll", "halal", "Plant colour"],
  ["E150a", "Plain caramel", "halal", "Sugar-based colour"],
  ["E150b", "Caustic sulphite caramel", "halal", "Sugar-based colour"],
  ["E150c", "Ammonia caramel", "halal", "Sugar-based colour"],
  ["E150d", "Sulphite ammonia caramel", "halal", "Sugar-based colour"],
  ["E151", "Black PN", "halal", "Synthetic colour"],
  ["E153", "Vegetable carbon", "halal", "Plant carbon"],
  ["E160a", "Carotenes", "halal", "Plant colour"],
  ["E160c", "Paprika extract", "halal", "Plant colour"],
  ["E161b", "Lutein", "halal", "Plant colour"],
  ["E162", "Beetroot red", "halal", "Plant colour"],
  ["E163", "Anthocyanins", "halal", "Plant colour"],
  ["E170", "Calcium carbonate", "halal", "Mineral"],
  ["E171", "Titanium dioxide", "halal", "Mineral colour"],
  ["E172", "Iron oxides", "halal", "Mineral colour"],
  ["E200", "Sorbic acid", "halal", "Synthetic preservative"],
  ["E202", "Potassium sorbate", "halal", "Synthetic preservative"],
  ["E210", "Benzoic acid", "halal", "Synthetic preservative"],
  ["E211", "Sodium benzoate", "halal", "Synthetic preservative"],
  ["E220", "Sulphur dioxide", "halal", "Preservative"],
  ["E223", "Sodium metabisulphite", "halal", "Preservative"],
  ["E250", "Sodium nitrite", "halal", "Preservative — check the meat itself is halal"],
  ["E260", "Acetic acid (vinegar)", "halal", "Acid"],
  ["E270", "Lactic acid", "halal", "Usually synthetic or plant-based"],
  ["E280", "Propionic acid", "halal", "Preservative"],
  ["E290", "Carbon dioxide", "halal", "Gas"],
  ["E300", "Ascorbic acid (vitamin C)", "halal", "Synthetic or plant"],
  ["E301", "Sodium ascorbate", "halal", "Synthetic"],
  ["E306", "Tocopherols (vitamin E)", "halal", "Plant"],
  ["E322", "Lecithin", "halal", "Usually soya/sunflower; animal-sourced would be doubtful", "lecithin"],
  ["E325", "Sodium lactate", "halal", "Synthetic or plant"],
  ["E330", "Citric acid", "halal", "Plant/synthetic"],
  ["E331", "Sodium citrates", "halal", "Plant/synthetic"],
  ["E333", "Calcium citrates", "halal", "Plant/synthetic"],
  ["E334", "Tartaric acid", "halal", "Plant"],
  ["E338", "Phosphoric acid", "halal", "Mineral acid"],
  ["E339", "Sodium phosphates", "halal", "Mineral"],
  ["E340", "Potassium phosphates", "halal", "Mineral"],
  ["E341", "Calcium phosphates", "halal", "Usually mineral"],
  ["E400", "Alginic acid", "halal", "Seaweed"],
  ["E401", "Sodium alginate", "halal", "Seaweed"],
  ["E406", "Agar", "halal", "Seaweed"],
  ["E407", "Carrageenan", "halal", "Seaweed"],
  ["E410", "Locust bean gum", "halal", "Plant"],
  ["E412", "Guar gum", "halal", "Plant"],
  ["E414", "Acacia gum", "halal", "Plant"],
  ["E415", "Xanthan gum", "halal", "Plant"],
  ["E418", "Gellan gum", "halal", "Plant"],
  ["E420", "Sorbitol", "halal", "Plant/synthetic"],
  ["E421", "Mannitol", "halal", "Plant/synthetic"],
  ["E422", "Glycerol / glycerine", "doubtful", "May be animal-fat derived; vegetable origin is halal", "glycerol"],
  ["E425", "Konjac gum", "halal", "Plant"],
  ["E430", "Polysorbate 80", "doubtful", "Fatty acids may be animal-derived", "polysorbate"],
  ["E431", "Polysorbate 40", "doubtful", "Fatty acids may be animal-derived", "polysorbate"],
  ["E432", "Polysorbate 20", "doubtful", "Fatty acids may be animal-derived", "polysorbate"],
  ["E433", "Polysorbate 80", "doubtful", "Fatty acids may be animal-derived", "polysorbate"],
  ["E434", "Polysorbate 60", "doubtful", "Fatty acids may be animal-derived", "polysorbate"],
  ["E435", "Polysorbate 65", "doubtful", "Fatty acids may be animal-derived", "polysorbate"],
  ["E436", "Polysorbate 65", "doubtful", "Fatty acids may be animal-derived", "polysorbate"],
  ["E440", "Pectin", "halal", "Fruit"],
  ["E441", "Gelatin", "haram", "Normally pork-derived; only fish or halal-certified gelatin is allowed", "gelatin"],
  ["E442", "Ammonium phosphatides", "doubtful", "May be animal-fat derived", "ammonium-phosphatides"],
  ["E450", "Sodium polyphosphates", "halal", "Mineral"],
  ["E451", "Potassium polyphosphates", "halal", "Mineral"],
  ["E452", "Calcium polyphosphates", "halal", "Mineral"],
  ["E460", "Cellulose", "halal", "Plant"],
  ["E461", "Methylcellulose", "halal", "Plant"],
  ["E464", "Hydroxypropyl methylcellulose", "halal", "Plant"],
  ["E466", "Carboxymethyl cellulose", "halal", "Plant"],
  ["E470a", "Sodium/potassium salts of fatty acids", "doubtful", "Fat source may be animal", "fatty-acid-salts"],
  ["E470b", "Magnesium salts of fatty acids", "doubtful", "Fat source may be animal", "fatty-acid-salts"],
  ["E471", "Mono- and diglycerides", "doubtful", "May be pork or non-halal animal fat; vegetable origin is halal", "emulsifier-e471"],
  ["E472a", "Acetic acid esters of mono/diglycerides", "doubtful", "May be animal-fat derived", "emulsifier-e472"],
  ["E472b", "Lactic acid esters of mono/diglycerides", "doubtful", "May be animal-fat derived", "emulsifier-e472"],
  ["E472c", "Citric acid esters of mono/diglycerides", "doubtful", "May be animal-fat derived", "emulsifier-e472"],
  ["E472d", "Tartaric acid esters of mono/diglycerides", "doubtful", "May be animal-fat derived", "emulsifier-e472"],
  ["E472e", "Diacetyl tartaric acid esters", "doubtful", "May be animal-fat derived", "emulsifier-e472"],
  ["E472f", "Mixed acetic and tartaric esters", "doubtful", "May be animal-fat derived", "emulsifier-e472"],
  ["E473", "Sucrose esters of fatty acids", "doubtful", "Fat source may be animal", "sucrose-esters"],
  ["E474", "Sucroglycerides", "doubtful", "Fat source may be animal", "sucrose-esters"],
  ["E475", "Polyglycerol esters of fatty acids", "doubtful", "Fat source may be animal", "polyglycerol-esters"],
  ["E476", "Polyglycerol polyricinoleate", "halal", "Usually vegetable (castor oil)"],
  ["E477", "Propylene glycol esters of fatty acids", "doubtful", "Fat source may be animal", "pg-esters"],
  ["E481", "Sodium stearoyl lactylate", "doubtful", "Stearic acid may be animal", "stearoyl-lactylate"],
  ["E482", "Calcium stearoyl lactylate", "doubtful", "Stearic acid may be animal", "stearoyl-lactylate"],
  ["E483", "Stearyl tartrate", "doubtful", "Stearic acid may be animal", "stearoyl-lactylate"],
  ["E491", "Sorbitan monostearate", "doubtful", "Stearic acid may be animal", "sorbitan-esters"],
  ["E492", "Sorbitan tristearate", "doubtful", "Stearic acid may be animal", "sorbitan-esters"],
  ["E500", "Sodium carbonates", "halal", "Mineral"],
  ["E501", "Potassium carbonates", "halal", "Mineral"],
  ["E503", "Ammonium carbonates", "halal", "Mineral"],
  ["E507", "Hydrochloric acid", "halal", "Mineral"],
  ["E508", "Potassium chloride", "halal", "Mineral"],
  ["E509", "Calcium chloride", "halal", "Mineral"],
  ["E511", "Magnesium chloride", "halal", "Mineral"],
  ["E524", "Sodium hydroxide", "halal", "Mineral"],
  ["E525", "Potassium hydroxide", "halal", "Mineral"],
  ["E526", "Calcium hydroxide", "halal", "Mineral"],
  ["E535", "Sodium ferrocyanide", "halal", "Mineral"],
  ["E542", "Bone phosphate", "haram", "Usually made from animal (often pork) bones", "bone-phosphate"],
  ["E551", "Silicon dioxide", "halal", "Mineral"],
  ["E552", "Calcium silicate", "halal", "Mineral"],
  ["E553b", "Talc", "halal", "Mineral"],
  ["E570", "Stearic acid", "doubtful", "May be animal-fat derived; vegetable stearic acid is halal", "stearic-acid"],
  ["E572", "Magnesium stearate", "doubtful", "May be animal-fat derived", "stearic-acid"],
  ["E575", "Glucono delta-lactone", "halal", "Plant"],
  ["E620", "Glutamic acid", "halal", "Fermentation"],
  ["E621", "Monosodium glutamate (MSG)", "halal", "Fermentation"],
  ["E622", "Monopotassium glutamate", "halal", "Fermentation"],
  ["E627", "Disodium guanylate", "halal", "Yeast/plant"],
  ["E631", "Disodium inosinate", "halal", "Fish/plant"],
  ["E635", "Disodium ribonucleotides", "doubtful", "May be meat/fish derived", "ribonucleotides"],
  ["E636", "Maltol", "halal", "Synthetic"],
  ["E640", "Glycine", "doubtful", "May be animal-derived", "glycine"],
  ["E900", "Polydimethylsiloxane", "halal", "Synthetic"],
  ["E901", "Beeswax", "halal", "Bee product — generally permitted"],
  ["E902", "Candelilla wax", "halal", "Plant wax"],
  ["E903", "Carnauba wax", "halal", "Plant wax"],
  ["E904", "Shellac", "doubtful", "Insect resin; many scholars advise avoiding", "shellac"],
  ["E905", "Microcrystalline wax", "halal", "Mineral"],
  ["E914", "Oxidised polyethylene wax", "halal", "Synthetic"],
  ["E920", "L-cysteine", "doubtful", "May come from human hair, feathers or synthetic sources", "cysteine"],
  ["E950", "Acesulfame K", "halal", "Synthetic sweetener"],
  ["E951", "Aspartame", "halal", "Synthetic sweetener"],
  ["E952", "Cyclamate", "halal", "Synthetic sweetener"],
  ["E953", "Isomalt", "halal", "Plant"],
  ["E954", "Saccharin", "halal", "Synthetic sweetener"],
  ["E955", "Sucralose", "halal", "Synthetic sweetener"],
  ["E957", "Thaumatin", "halal", "Plant protein"],
  ["E960", "Steviol glycosides (stevia)", "halal", "Plant"],
  ["E965", "Maltitol", "halal", "Plant"],
  ["E967", "Xylitol", "halal", "Plant"],
  ["E968", "Erythritol", "halal", "Plant"],
  ["E999", "Quillaia extract", "halal", "Plant"],
  ["E1105", "Lysozyme", "halal", "Egg protein"],
  ["E1200", "Polydextrose", "halal", "Plant"],
  ["E1400", "Modified starch", "halal", "Plant"],
  ["E1404", "Oxidised starch", "halal", "Plant"],
  ["E1412", "Distarch phosphate", "halal", "Plant"],
  ["E1442", "Hydroxypropyl distarch phosphate", "halal", "Plant"],
  ["E1505", "Triethyl citrate", "halal", "Synthetic"],
  ["E1518", "Glyceryl triacetate (triacetin)", "doubtful", "Glycerol source may be animal", "triacetin"],
  ["E1520", "Propylene glycol", "halal", "Synthetic"]
];

const ENUM_MAP = {};
for (const [code, name, status, note, key] of E_TABLE) {
  ENUM_MAP[code] = { code, name, status, note, key: key || code.toLowerCase() };
}

/* Ingredient keyword rules.
   status: haram | doubtful | halal-ish marker */
const INGREDIENT_RULES = [
  {
    key: "pork", status: "haram", label: "Pork / pig-derived",
    re: /\b(pork|pig|pigs|swine|porcine|lard|bacon|prosciutto|pancetta|chorizo|pepperoni|salami|pork\s*gelatin|pig\s*fat)\b/i,
    note: "Pork and all its derivatives are haram."
  },
  {
    key: "ham", status: "doubtful", label: "Ham (usually pork)",
    re: /\bham\b(?!\s*(?:burger|sandwich))/i,
    note: "Ham is normally pork. Chicken/turkey ham is fine only if certified halal."
  },
  {
    key: "pork-gelatin", status: "haram", label: "Pork gelatin",
    re: /\b(pork|porcine|pig)\s*(gelatin|gelatine)\b|\bgelatin(e)?\s*(pork|porcine)\b|豚ゼラチン|ゼラチン[^。\n]{0,10}豚/i,
    note: "Gelatin made from pork is haram."
  },
  {
    key: "beef-gelatin", status: "halal", label: "Beef/cow gelatin",
    re: /\b(beef|bovine|cow|cattle)\s*(gelatin|gelatine)\b|\bgelatin(e)?\s*(beef|bovine|cow)\b|牛[^。\n]{0,10}ゼラチン|ゼラチン[^。\n]{0,10}牛/i,
    note: "Cow/beef gelatin. Halal when the cattle were slaughtered halal — check certification if unsure."
  },
  {
    key: "fish-gelatin", status: "halal", label: "Fish gelatin",
    re: /\bfish\s*gelatin(e)?\b|魚[^。\n]{0,10}ゼラチン|ゼラチン[^。\n]{0,10}魚/i,
    note: "Fish gelatin is accepted by most scholars."
  },
  {
    key: "gelatin", status: "doubtful", label: "Gelatin (source unspecified)",
    re: /\b(gelatin|gelatine|isinglass)\b|ゼラチン/i,
    note: "Source not stated. Pork gelatin is haram; beef (cow) and fish gelatin are halal. Check the source/certification."
  },
  {
    key: "carmine", status: "haram", label: "Carmine / cochineal (E120)",
    re: /\b(carmine|carminic\s*acid|cochineal|natural\s*red\s*4)\b/i,
    note: "Red colour made from insects; avoided by most halal authorities."
  },
  {
    key: "alcohol", status: "haram", label: "Alcohol / ethanol",
    re: /\b(alcohol|ethanol|ethyl\s*alcohol|wine|beer|vodka|whisky|whiskey|rum|brandy|liqueur|cider|sake|tequila|gin|champagne|prosecco)\b/i,
    note: "Intoxicating alcohol is haram. Small amounts used as a carrier are still doubtful to many scholars."
  },
  {
    key: "vanilla-extract", status: "doubtful", label: "Vanilla extract",
    re: /\b(vanilla\s*extract|vanillin\s*in\s*alcohol)\b/i,
    note: "Often extracted with alcohol; alcohol-free vanilla is available."
  },
  {
    key: "rennet", status: "doubtful", label: "Animal rennet",
    re: /\b(animal\s*rennet|rennet|rennin|chymosin)\b/i,
    note: "Rennet from non-halal slaughtered animals is doubtful. Microbial rennet is halal."
  },
  {
    key: "pepsin", status: "haram", label: "Pepsin",
    re: /\bpepsin\b/i,
    note: "Usually extracted from pork stomachs."
  },
  {
    key: "emulsifier-e471", status: "doubtful", label: "Mono- and diglycerides (E471)",
    re: /\b(mono\s*-?\s*and\s*di\s*-?\s*glycerides?|mono\s*-?\s*diglycerides?|diglycerides?)\b/i,
    note: "Can be made from pork fat. Only vegetable or halal-certified sources are safe."
  },
  {
    key: "glycerol", status: "doubtful", label: "Glycerol / glycerine",
    re: /\b(glycerol|glycerine|glycerin)\b/i,
    note: "May be animal-fat derived. Vegetable glycerine is halal."
  },
  {
    key: "stearic-acid", status: "doubtful", label: "Stearic acid / stearates",
    re: /\b(stearic\s*acid|stearate|magnesium\s*stearate|calcium\s*stearate)\b/i,
    note: "May be animal-fat derived."
  },
  {
    key: "shortening", status: "doubtful", label: "Shortening",
    re: /\bshortening\b/i,
    note: "Could contain animal fat unless stated vegetable."
  },
  {
    key: "tallow", status: "doubtful", label: "Tallow / suet",
    re: /\b(tallow|suet|beef\s*fat|animal\s*fat)\b/i,
    note: "Animal fat — only halal if from halal-slaughtered animals."
  },
  {
    key: "l-cysteine", status: "doubtful", label: "L-cysteine (E920)",
    re: /\b(l\s*-?\s*cysteine|cysteine)\b/i,
    note: "May be produced from human hair, duck feathers or synthetically."
  },
  {
    key: "shellac", status: "doubtful", label: "Shellac / confectioner's glaze",
    re: /\b(shellac|confectioner'?s\s*glaze|confectionery\s*glaze)\b/i,
    note: "Insect-derived glaze; many scholars advise avoiding it."
  },
  {
    key: "natural-flavour", status: "doubtful", label: "Natural flavour (unspecified)",
    re: /\b(natural\s*flavou?r(?:ing)?s?|flavou?ring)\b/i,
    note: "Unknown source — may be carried in alcohol or come from animals. Check certification."
  },
  {
    key: "mono-sodium", status: "halal", label: "MSG / glutamates",
    re: /\b(monosodium\s*glutamate|msg)\b/i,
    note: "Fermentation-derived, halal."
  },
  {
    key: "plant-lecithin", status: "halal", label: "Plant lecithin (soya/sunflower)",
    re: /\b(soya?\s*lecithin|sunflower\s*lecithin|lecithin\s*\(\s*(soya?|soy|sunflower)\b)/i,
    note: "Plant-derived emulsifier, halal."
  },
  {
    key: "whey-milk", status: "halal", label: "Whey / milk protein",
    re: /\b(whey|milk\s*protein|skimmed\s*milk|milk\s*powder)\b/i,
    note: "Milk-derived protein, halal."
  },
  {
    key: "cocoa", status: "halal", label: "Cocoa",
    re: /\b(cocoa|cacao|kakao)(\s*(powder|butter|mass|paste|liquor|solids?))?\b/i,
    note: "Plant ingredient, halal."
  },
  {
    key: "sweetener", status: "halal", label: "Sucralose / stevia sweetener",
    re: /\b(sucralose|stevia|steviol\s*glycosides?)\b/i,
    note: "Synthetic/plant sweetener, halal."
  },
  {
    key: "ja-pork", status: "haram", label: "Pork (Japanese: 豚)",
    re: /豚|ポーク|ハム(?!バーガー)/,
    note: "Pork is haram (Japanese ingredient lists)."
  },
  {
    key: "ja-gelatin", status: "doubtful", label: "Gelatin (Japanese: ゼラチン)",
    re: /ゼラチン/,
    note: "Usually pork or non-halal beef. Fish or halal-certified gelatin is allowed."
  },
  {
    key: "ja-alcohol", status: "haram", label: "Alcohol (Japanese: アルコール)",
    re: /アルコール/,
    note: "Intoxicating alcohol is haram."
  },
  {
    key: "ja-flavour", status: "doubtful", label: "Flavouring (Japanese: 香料)",
    re: /香料/,
    note: "Source unspecified — may be animal-derived or alcohol-carried. Check certification."
  },
  {
    key: "ja-lecithin", status: "halal", label: "Soy lecithin (Japanese: 大豆レシチン)",
    re: /大豆レシチン|レシチン[^。\n]{0,12}大豆/,
    note: "Plant-derived emulsifier, halal."
  },
  {
    key: "ja-whey-cocoa", status: "halal", label: "Whey / cocoa (Japanese: ホエイ・ココア)",
    re: /ホエイたんぱく|ホエイプロテイン|ココア/,
    note: "Milk protein / plant cocoa, halal."
  },
  {
    key: "halal-label", status: "halal", label: "Halal certified",
    re: /\b(halal|certified\s*halal)\b|حلال/i,
    note: "Product declares halal certification."
  }
];

/* Video screening rules: automatic text analysis */
const VIDEO_RULES = [
  {
    key: "music", label: "Music, song & dance", weight: 2,
    words: ["music", "song", "songs", "official video", "official music video", "remix", "concert", "live performance", "dance", "dancing", "choreography", "karaoke", "lyrics", "album", "mixtape", "rap", "hip hop", "trap beat", "spotify", "itunes"]
  },
  {
    key: "immodesty", label: "Immodesty / nudity", weight: 3,
    words: ["bikini", "lingerie", "swimsuit", "underwear", "onlyfans", "nude", "nudity", "naked", "sexy", "twerk", "striptease", "modelling", "pageant", "topless", "seductive", "provocative"]
  },
  {
    key: "intoxicants", label: "Alcohol, drugs & smoking", weight: 3,
    words: ["alcohol", "beer", "wine", "vodka", "whisky", "whiskey", "cocktail", "drunk", "drugs", "marijuana", "cannabis", "weed", "cocaine", "heroin", "vape", "vaping", "smoking", "shisha", "hookah", "cigarette"]
  },
  {
    key: "gambling", label: "Gambling", weight: 3,
    words: ["casino", "gambling", "betting", "bet", "poker", "lottery", "jackpot", "roulette", "slots", "sportsbook"]
  },
  {
    key: "violence", label: "Violence / horror", weight: 2,
    words: ["gore", "gory", "blood", "murder", "horror", "torture", "execution", "beheading", "killing", "massacre", "war footage", "graphic violence", "disturbing"]
  },
  {
    key: "occult", label: "Occult / shirk", weight: 3,
    words: ["black magic", "magic spell", "spell", "witchcraft", "horoscope", "astrology", "tarot", "psychic", "fortune teller", "exorcism", "demon", "satanic", "illuminati", "occult", "superstition"]
  },
  {
    key: "immorality", label: "Dating & immorality", weight: 2,
    words: ["dating", "girlfriend", "boyfriend", "kiss", "romance", "affair", "one night stand", "lgbt", "pride parade", "valentine", "flirting", "makeout"]
  },
  {
    key: "haram-food", label: "Haram food", weight: 2,
    words: ["pork", "bacon", "ham sandwich", "wine tasting", "beer pong", "cooking with wine", "lard", "gelatin dessert"]
  },
  {
    key: "unislamic", label: "Anti-Islamic content", weight: 3,
    words: ["insult islam", "mock islam", "islamophobia", "anti islam", "burn quran", "quran burning", "blasphemy"]
  }
];

const VIDEO_SAFE = [
  "quran", "qur'an", "tafsir", "seerah", "sunnah", "hadith", "lecture", "khutbah",
  "nasheed", "halal", "islam", "islamic", "muslim", "prayer", "salah", "ramadan",
  "hifz", "tajweed", "dhikr", "dua", "ruqyah", "mosque", "masjid", "prophet",
  "kids learning", "documentary", "science", "history", "cooking", "recipe", "education", "family"
];

/* Curated video library categories */
const LIBRARY = [
  { icon: "📖", title: "Quran Recitation", desc: "Beautiful recitations of the Qur'an, full and short surahs", q: "quran recitation beautiful" },
  { icon: "🕌", title: "Tafsir & Explanation", desc: "Understand the meaning of the Qur'an verse by verse", q: "quran tafsir english explanation" },
  { icon: "🕋", title: "Seerah & Prophets", desc: "The life of Prophet Muhammad ﷺ and the prophets before him", q: "seerah prophet muhammad life lecture" },
  { icon: "🎤", title: "Islamic Lectures", desc: "English lectures and khutbahs from trusted speakers", q: "islamic lecture english khutbah" },
  { icon: "🎵", title: "Nasheed (no music)", desc: "Vocal-only nasheed and du'a", q: "nasheed no music vocal only" },
  { icon: "🧒", title: "Kids & Family", desc: "Islamic cartoons, stories and learning for children", q: "islamic cartoons for kids english" },
  { icon: "📿", title: "Dhikr & Ruqyah", desc: "Morning/evening dhikr and Qur'anic ruqyah", q: "morning evening dhikr ruqyah quran" },
  { icon: "🍲", title: "Halal Cooking", desc: "Halal recipes and kitchen tips", q: "halal recipes cooking" },
  { icon: "🎬", title: "Documentaries", desc: "History, science and civilisation — family friendly", q: "islamic history documentary english" },
  { icon: "🌙", title: "Ramadan & Hajj", desc: "Ramadan reminders, Hajj and Umrah guides", q: "ramadan reminders hajj umrah guide" },
  { icon: "🗣️", title: "Arabic Learning", desc: "Learn Qur'anic Arabic step by step", q: "learn quranic arabic course" },
  { icon: "👨‍👩‍👧", title: "Muslim Family", desc: "Marriage, parenting and family life in Islam", q: "muslim family parenting marriage islamic lecture" }
];

/* Small offline demo product database (barcodes) */
const DEMO_PRODUCTS = {
  "5449000000996": {
    name: "Coca-Cola Classic", brand: "Coca-Cola",
    ingredients: "Carbonated water, sugar, colour (caramel E150d), phosphoric acid, natural flavourings including caffeine",
    image: ""
  },
  "3017620422003": {
    name: "Nutella Hazelnut Spread", brand: "Ferrero",
    ingredients: "Sugar, palm oil, hazelnuts, skimmed milk powder, cocoa, lecithin (soya), vanillin",
    image: ""
  },
  "7622300336738": {
    name: "Oreo Original", brand: "Oreo / Mondelez",
    ingredients: "Wheat flour, sugar, palm oil, rapeseed oil, wheat starch, low-fat cocoa, glucose-fructose syrup, raising agents (ammonium carbonates, potassium carbonates, sodium carbonates), salt, emulsifiers (soy lecithins), acidity regulator (sodium hydroxide), flavourings",
    image: ""
  },
  "044000032029": {
    name: "Oreo Cookies", brand: "Oreo / Nabisco",
    ingredients: "Unbleached enriched flour (wheat flour, niacin, reduced iron, thiamine mononitrate, riboflavin, folic acid), sugar, palm and/or canola oil, cocoa (processed with alkali), high fructose corn syrup, leavening (baking soda and/or calcium phosphate), salt, soy lecithin, chocolate, artificial flavor",
    image: ""
  },
  "5000159461122": {
    name: "Snickers Bar", brand: "Mars",
    ingredients: "Milk chocolate (sugar, cocoa butter, chocolate, skim milk, lactose, milkfat, soy lecithin), peanuts, corn syrup, sugar, palm oil, skim milk, lactose, salt, egg whites, artificial flavor",
    image: ""
  },
  "4902777258706": {
    name: "Yan Yan Cookies & Cream 48g", brand: "Meiji",
    ingredients: "Cookie cream (vegetable oil, sugar, lactose, whole milk powder, skimmed milk powder, crushed cookies), cracker (wheat flour, sugar, vegetable oil, shortening, salt, whole milk powder, yeast, cheese powder), topping (sugar, starch, corn flour, starch syrup), emulsifier, leavening agent, colourings (caramel, beet red, gardenia yellow, flavonoids, carotenoids), flavouring, thickener (polysaccharides). Contains wheat, milk, soy.",
    image: ""
  }
};
