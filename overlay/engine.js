const cash = value => value.toLocaleString('ru-RU')+' ₽';
const categories = {cream:'Крем для лица',serum:'Сыворотка',balm:'Бальзам для тела',cleanser:'Очищение',
  spf:'SPF',perfume:'Парфюмерия',lipstick:'Помада',mascara:'Тушь для ресниц',deodorant:'Дезодорант',aftershave:'Уход после бритья'};
const patterns = {cream:'крем[а-я]*(?![а-я]|\\s+для\\s+(?:тела|рук))',serum:'сыворотк[а-я]*',balm:'бальзам[а-я]*',
  cleanser:'умывалк[а-я]*|очищени[а-я]*|пенк[а-я]*',spf:'spf|спф|солнцезащит[а-я]*',
  perfume:'парфюм[а-я]*|дух[иов]*|туалетн[а-я]*\\s+вод[а-я]*',lipstick:'помад[а-я]*',mascara:'туш[ьи]',
  deodorant:'дезодорант[а-я]*|антиперспирант[а-я]*',aftershave:'после\\s+бритья'};
const receiving = {delivery: 'Доставка', pickup: 'Самовывоз'};
const initial = {mode: 'routine', budget: 5000, receiving: 'delivery',
  categories: ['cream', 'serum', 'balm'], fragrance: false, cheaper: false, light: false};
const maxBudget = 50000;
const budgetErrorMessage = 'Укажите целый бюджет от 1 до 50 000 ₽.';
const budgetTargetPhrase = /(?:примерно\s+на|около|порядка|в районе|на сумму(?:\s+около)?)(?=\s*\d)/i;
const budgetAmount = /(?<![\p{L}\p{N}])(?:до\s*|не дороже\s*|бюджет\s*(?:[:—]\s*|-\s+)?|(?:примерно\s+на|около|порядка|в районе|на сумму(?:\s+около)?)\s*)([−-]?\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)*)(?![\d.,]\d|\d|\s*\d|\s*(?:мл|ml|мм|mm|см|cm|г|g|л|l|шт|%)(?!\p{L}))(?:\s*(тыс[а-я]*\.?|[кk](?![а-яa-z])))?(?:\s*(?:₽|(?:руб(?:лей|ля)?\.?|р\.)(?!\p{L})))?/iu;

function parseBudgetRubles(text, thousands = false) {
  let amount = text.replace(/\s/g, '').replace('−', '-');
  if (!thousands && /^-?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(amount)) amount = amount.replaceAll('.', '');
  else if (!thousands && /^-?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(amount)) amount = amount.replaceAll(',', '');
  if (!/^-?\d+(?:[.,]\d+)?$/.test(amount)) return NaN;
  const [whole, fraction = ''] = amount.split(/[.,]/);
  const scale = thousands ? 3 : 0;
  if (/[^0]/.test(fraction.slice(scale))) return NaN;
  const rubles = Number(whole) * 10 ** scale;
  return rubles + (amount.startsWith('-') ? -1 : 1) * Number(fraction.slice(0, scale).padEnd(scale, '0'));
}

const validBudget = amount => Number.isInteger(amount) && amount >= 1 && amount <= maxBudget;

function readQuery(raw) {
  const q = raw.trim().toLowerCase().replace(/ё/g,'е').replace(/[\u00a0\u202f]/g,' ');
  if (!q) return {error:'Введите запрос или выберите пример.'};
  const mode = /повтор|снова заказать|тот же/.test(q) ? 'repeat'
    : /замен|дешевле прошл/.test(q) && !/собер|набор|корзин|уход до/.test(q) ? 'replace' : 'routine';
  const matched = Object.entries(patterns).filter(([,pattern])=>new RegExp(pattern,'i').test(q)).map(([key])=>key);
  const excludes = Object.entries(patterns).filter(([,pattern]) =>
    new RegExp('(?:без|убери|не добавляй)\\s+(?:'+pattern+')|(?:'+pattern+')\\s+(?:уже )?есть','i').test(q)).map(([key])=>key);
  const wantsRoutine = /собер|набор|корзин|уход/.test(q);
  if (!wantsRoutine&&!matched.length&&mode==='routine') return {error:'Попробуйте указать категорию ухода: крем, сыворотка, бальзам, очищение или SPF.'};
  const base = wantsRoutine&&mode==='routine'&&(!matched.length||(/уход/.test(q)&&matched.every(key=>['cream','cleanser'].includes(key))))
    ? [...new Set(['cream','serum','balm',...matched])] : matched;
  const desired = (mode==='routine' ? base : ['cream']).filter(key=>!excludes.includes(key));
  if (mode!=='routine' && matched.some(key=>key!=='cream')) return {error:'Сравнение с сохранённой ценой доступно для крема для лица.'};
  const budgetText = q.match(budgetAmount);
  const budget = budgetText ? parseBudgetRubles(budgetText[1], Boolean(budgetText[2])) : initial.budget;
  if (!validBudget(budget)) return {error:budgetErrorMessage};
  return {mode,budget,budgetTarget: Boolean(budgetText && budgetTargetPhrase.test(budgetText[0])),receiving:/самовывоз|заберу/.test(q)?'pickup':'delivery',categories:desired,
    fragrance:/без\s+(?:отдуш|ароматизатор|запах|parfum|fragrance)/.test(q),cheaper:mode==='replace'||/дешевле|не дороже(?!\s*\d)/.test(q),
    light:/легк[а-я]* текстур/.test(q)};
}
const ingredientAliases = {ланолин: 'lanolin', ниацинамид: 'niacinamide', глицерин: 'glycerin',
  лимонен: 'limonene', линалоол: 'linalool', отдушка: 'fragrance', парфюм: 'fragrance'};
const catalogueExclusionClaims = [
  {label:'без силиконов', query:/без\s+силикон(?:а|ов)?(?!\p{L})/iu,
    published:/без\s+силикон(?:а|ов)?(?!\p{L})|silicone[- ]free/iu},
  {label:'без спирта', query:/без\s+(?:этилового\s+)?спирта(?!\p{L})/iu,
    published:/без\s+(?:этилового\s+)?спирта(?!\p{L})|(?:ethyl[- ]?)?alcohol[- ]free/iu}
];

function ingredientTerms(text) {
  return [...new Set(text.toLowerCase().replace(/ё/g, 'е').split(/[,;]+/)
    .map(value => value.trim()).filter(value => /^[\p{L}\p{N} -]{2,45}$/u.test(value)))].slice(0, 8);
}

const scentPatterns = {
  get роза() { return roseMention; }, лотос: /лотос|lotus/i, лаванда: /лаванд|lavender/i,
  ваниль: /ванил|vanilla/i, пион: /пион|peony/i, жасмин: /жасмин|jasmine/i,
  цитрус: /цитрус|citrus/i, мускус: /мускус|musk/i, сандал: /сандал|sandalwood/i,
  кедр: /кедр|cedar/i, древесный: /древесн|woody/i,
  сладкий: /сладк|sweet|гурман|карамел|десерт|яблочн[а-я]*\s+пирог|apple\s+pie|vanilla\s+sugar/i
};

function matchesScent(item, note) {
  const text = (item.name || '') + ' ' + (item.notes || '');
  const normalized = note.toLowerCase().trim();
  return scentPatterns[normalized]?.test(text) ?? text.toLowerCase().includes(normalized);
}

function isScentedProduct(item) {
  return Boolean(item.notes) || /парфюм|духи|аромат|свеч|диффузор|саше|с отдуш/iu.test(item.name) ||
    ['perfume', 'perfumeMini', 'roseCandle', 'diffuser', 'roomSpray', 'homeSachet'].includes(item.category);
}

const priorities = {
  match: 'По запросу',
  price: 'Дешевле',
  rating: 'Выше оценка',
  full: 'Больше товаров',
  budget: 'Ближе к лимиту'
};

function requestedPriority(text) {
  if (/по рейтингу|высок[а-я]* рейтинг|по отзывам|лучш[а-я]* оценк|выше оценк/i.test(text)) return 'rating';
  if (/(?:больше|побольше|максимум)\s+(?:товар|позиц|средств)/i.test(text)) return 'full';
  if (/подешевле|недорог|экономн|сам[а-я]* деш[её]в/i.test(text)) return 'price';
  if (budgetTargetPhrase.test(text) || /ближ[е] к (?:лимиту|бюджету)|подороже|премиальн/i.test(text)) return 'budget';
  return 'match';
}

function productIdentity(item) {
  // Different sizes of the same product should not fill two places in a set.
  return item.href?.split(/[?#]/)[0].replace(/\/sku\/[^/]+\/?$|\/$/g, '') || item.id;
}

function ratingValue(item) {
  const value = Number(String(item.rating ?? '').replace(',', '.'));
  return value >= 1 && value <= 5 ? value : 0;
}

const searchTextureRules = {
  light: {
    query: /легк[а-я]*\s+(?:текстур|крем|флюид|средств|гел)|невесом[а-я]*\s+текстур|текстур[а-я]*\s+(?:легк|невесом)/iu,
    match: /(?:легк[а-я]*|невесом[а-я]*)\s+текстур|текстур[а-я]*\s+(?:легк[а-я]*|невесом[а-я]*)/iu,
    conflict: /(?:плотн[а-я]*|тяжел[а-я]*)\s+текстур/iu,
    label: 'лёгкая текстура'
  },
  absorbs: {
    query: /(?:быстр[а-я]*|мгновенн[а-я]*|моментальн[а-я]*)\s*впит|впит[а-я]*\s+(?:очень\s+)?(?:быстро|мгновенно|моментально|за\s+секунд)/iu,
    match: /(?<!не\s)(?:быстр[а-я]*|мгновенн[а-я]*|моментальн[а-я]*)\s*(?:и\s+равномерно\s+)?впитыва|(?<!не\s)впитыва[а-я]*\s+(?:очень\s+)?(?:быстро|мгновенно|моментально|за\s+секунд)/iu,
    conflict: /(?:медленно|плохо|не сразу|не быстро)\s+впитыва/iu,
    label: 'быстро впитывается'
  },
  nonSticky: {
    query: /не\s+(?:лип|был[а-я]*\s+лип|оставля[а-я]*\s+(?:ощущени[а-я]*\s+)?лип)|без\s+(?:ощущени[а-я]*\s+)?лип|нелипк/iu,
    match: /не\s+(?:липнет|оставля[а-я]*\s+(?:чувств[а-я]*\s+|ощущени[а-я]*\s+)?лип)|без\s+(?:ощущени[а-я]*\s+)?лип|нелипк/iu,
    conflict: /(?<!не\s)оставля[а-я]*\s+(?:ощущени[а-я]*\s+)?лип|(?<!не)(?<!без\s)липк[а-я]*\s+(?:текстур|финиш)/iu,
    label: 'без липкости'
  },
  noGlitter: {
    query: /без\s+(?:блесток|глиттера|шиммера)/iu,
    match: /без\s+(?:блесток|глиттера|шиммера)/iu,
    conflict: /(?:с\s+(?:блестками|глиттером|шиммером)|перламутров[а-я]+)/iu,
    label: 'без блёсток'
  },
  untinted: {
    query: /без\s+(?:оттенка|цвета)|бесцветн[а-я]+/iu,
    match: /без\s+(?:оттенка|цвета)|бесцветн[а-я]+/iu,
    conflict: /(?:с\s+оттенком|оттеночн[а-я]+|тонирующ[а-я]+)/iu,
    label: 'без оттенка'
  }
};

const catalogNormalize = value => String(value ?? '').toLowerCase().replace(/ё/g, 'е');

function searchTexturePreferences(query) {
  const text = catalogNormalize(query);
  return Object.keys(searchTextureRules).filter(key => searchTextureRules[key].query.test(text));
}

function catalogTextureEvidence(item, preferences) {
  const text = catalogNormalize([item.name, item.description].filter(Boolean).join('. ')).replace(/\s+/gu, ' ');
  const matched = [];
  let conflicts = 0;
  for (const key of preferences) {
    const rule = searchTextureRules[key];
    if (rule.conflict.test(text.replace(new RegExp(rule.match.source, 'giu'), ' '))) conflicts++;
    else if (rule.match.test(text)) matched.push(key);
  }
  const lightFormat = catalogNormalize(item.name).match(/крем\s*[-–—]?\s*гель|флюид[а-я]*/u)?.[0];
  const lightClaim = searchTextureRules.light.match.test(text) && !searchTextureRules.light.conflict.test(text);
  return {matched, conflicts, lightClaim, lightFormat};
}

function catalogQueryFacts(item, query) {
  const preferences = searchTexturePreferences(query);
  if (!preferences.length) return [];
  const {matched, conflicts, lightClaim, lightFormat} = catalogTextureEvidence(item, preferences);
  if (matched.length) return ['В карточке: ' + matched.map(key => searchTextureRules[key].label).join(', ')];
  if (lightClaim && !conflicts) return ['В карточке: лёгкая текстура'];
  if (lightFormat && !conflicts) return [lightFormat.startsWith('крем') ? 'Формат: крем-гель' : 'Формат: флюид'];
  return [];
}

const catalogQueryStopWords = new Set(('а в во для до за и из или к как на над не но о от по под при с со у через что который ' +
  'которая которое которые нужен нужна нужно нужны хочется хочу ищу подбери найди покажи посоветуй меня мне есть руб рублей ' +
  'быстро впитывается впитывался липнет липкий липкости липкую текстура текстурой легкая легкий легкой без').split(' '));

const catalogVariantMarkers = [
  {penalty: 1, match: /(?<!\p{L})(?:водостойк[а-я]*|влагостойк[а-я]*|waterproof|water-resistant)(?!\p{L})/u},
  {penalty: 2, match: /(?<!\p{L})(?:набор[а-я]*|комплект[а-я]*|duo|kit|set)(?!\p{L})/u},
  {penalty: 2, match: /(?<!\p{L})(?:сменн[а-я]*\s+блок|рефил[а-я]*|refill)(?!\p{L})/u},
  {penalty: 1, match: /(?<!\p{L})(?:миниатюр[а-я]*|мини-верси[а-я]*|travel\s+size)(?!\p{L})/u}
];

const catalogKind = category => ({perfumeMini:'perfume', roseHand:'hand', roseBody:'body', roseCandle:'candle'})[category] || category;
const catalogWords = value => catalogNormalize(value).match(/[\p{L}\p{N}]+/gu) || [];

function catalogTermMatches(term, words) {
  if (words.has(term)) return true;
  if (!/^[а-я]{5,}$/u.test(term)) return false;
  const trimInflection = word => word.replace(/(?:иями|ами|ями|ыми|ими|ого|его|ому|ему|ая|яя|ое|ее|ые|ие|ую|юю|ой|ый|ий|ом|ем|ов|ев|ам|ям|ах|ях|а|я|ы|и|у|ю|е|о|ь)$/u, '');
  return [...words].some(word => /^[а-я]+$/u.test(word) && trimInflection(word) === trimInflection(term));
}

function rankCatalogItems(items, originalQuery, criteria = {}) {
  const query = catalogNormalize(originalQuery).replace(/[\u00a0\u202f]/g,' ').replace(budgetAmount, ' ');
  const terms = [...new Set(catalogWords(query).filter(term => !catalogQueryStopWords.has(term)))];
  const preferences = searchTexturePreferences(originalQuery);
  const variantMarkers = catalogVariantMarkers.filter(marker => !marker.match.test(query));
  const ranked = items.map((item, index) => {
    const title = catalogNormalize([item.brand, item.name, item.variant].filter(Boolean).join(' '));
    const words = new Set(catalogWords(title));
    const matched = terms.filter(term => catalogTermMatches(term, words)).length;
    const exact = terms.length > 0 && terms.every(term => words.has(term));
    const variants = variantMarkers.reduce((sum, marker) => sum + (marker.match.test(title) ? marker.penalty : 0), 0);
    const evidence = catalogTextureEvidence(item, preferences);
    const texture = evidence.matched.length * 3 || (preferences.length && (evidence.lightClaim ? 2 : Number(Boolean(evidence.lightFormat))));
    return {item, index, matched, exact, variants, texture, conflicts: evidence.conflicts, kind: catalogKind(item.category)};
  });
  const exactKinds = new Map();
  if (criteria.literalSearch && terms.length > 1) {
    for (const match of ranked) {
      if (!match.exact || !match.kind || match.kind === 'catalog' || match.variants) continue;
      exactKinds.set(match.kind, (exactKinds.get(match.kind) || 0) + 1);
    }
  }
  const leadingKinds = [...exactKinds].sort((a,b) => b[1] - a[1]);
  const lead = leadingKinds[0]?.[1] > (leadingKinds[1]?.[1] || 1) ? leadingKinds[0][0] : '';
  const requestedKinds = new Set((criteria.categories || []).map(catalogKind));
  const inScope = match => !requestedKinds.size || requestedKinds.has(match.kind);
  const unavailable = match => Number(match.item.available === false);

  return ranked.sort((a,b) => {
    if (criteria.literalSearch) {
      return unavailable(a) - unavailable(b) || Number(b.exact) - Number(a.exact) || b.matched - a.matched ||
        Number(b.kind === lead) - Number(a.kind === lead) ||
        a.variants - b.variants || a.index - b.index;
    }
    return Number(inScope(b)) - Number(inScope(a)) || unavailable(a) - unavailable(b) ||
      a.conflicts - b.conflicts || b.texture - a.texture || b.matched - a.matched ||
      a.variants - b.variants || a.index - b.index;
  }).map(({item}) => item);
}

function recommendationFacts(item, criteria) {
  const facts = criteria.originalQuery && !criteria.gift ? catalogQueryFacts(item, criteria.originalQuery) : [];
  const note = item.editNote || criteria.scentTerm || criteria.giftScent || (criteria.focusCategory === item.category && criteria.focusNote);
  if (note && matchesScent(item, note)) {
    const verifiedNote = item.notes && matchesScent({name: '', notes: item.notes}, note);
    facts.push((verifiedNote ? 'Нота в карточке: ' : 'Указано в названии: ') + note);
  } else if (criteria.rose && roseMention.test(item.name)) facts.push('Роза в названии');
  if (criteria.fragrance && item.fragranceFree) facts.push('Указано «без отдушки»');
  for (const claim of criteria.exclusionClaims || []) {
    if (hasExclusionClaim(item, claim)) facts.push('Указано «' + claim + '»');
  }
  if (criteria.ingredients?.length && item.ingredients?.length && !reason(item, criteria)) facts.push('Проверили опубликованный состав');
  if (criteria.light && !criteria.originalQuery && item.light) facts.push('Лёгкая текстура');
  if (criteria.favoriteBrand && item.brand?.toLowerCase() === criteria.favoriteBrand.toLowerCase()) facts.push('Любимый бренд');
  if (criteria.referenceVolume && sameVolume(item.variant, criteria.referenceVolume)) facts.push('Объём как у сохранённого товара');
  if (criteria.referencePriceDirection && criteria.referencePrice && !reason(item, criteria)) {
    facts.push(({more: 'Дороже', less: 'Дешевле', 'at-most': 'Не дороже'})[criteria.referencePriceDirection] + ' сохранённого товара');
  }
  return facts;
}

function sameVolume(a, b) {
  const read = value => String(value ?? '').toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*мл/)?.[1]?.replace(',', '.');
  return Boolean(read(a) && read(a) === read(b));
}

function rankRecommendations(groups, criteria) {
  const fit = new Map();
  for (const item of new Set(groups.flat())) {
    const scentMismatch = criteria.giftScentPreferred && criteria.giftScent && isScentedProduct(item) && !matchesScent(item, criteria.giftScent);
    fit.set(item, recommendationFacts(item, criteria).length - Number(Boolean(scentMismatch)));
  }
  const target = criteria.budget;
  const scores = groups.map(items => ({
    items,
    fit: items.reduce((sum, item) => sum + fit.get(item), 0) / items.length,
    rating: items.reduce((sum, item) => sum + ratingValue(item), 0) / items.length,
    catalog: items.reduce((sum, item) => sum + (item.catalogRank ?? 0), 0) / items.length,
    price: total(items)
  }));
  return scores.sort((a, b) => {
    const priority = criteria.priority === 'price' ? a.price - b.price
      : criteria.priority === 'rating' ? b.rating - a.rating
      : criteria.priority === 'full' ? b.items.length - a.items.length
      : criteria.priority === 'budget' ? Math.abs(a.price - target) - Math.abs(b.price - target) : 0;
    return priority || b.fit - a.fit || a.catalog - b.catalog || a.price - b.price;
  }).map(score => score.items);
}

function hasExclusionClaim(item, label) {
  const rule = catalogueExclusionClaims.find(claim=>claim.label===label);
  return Boolean(rule?.published.test([item.name,item.description].filter(Boolean).join('. ')));
}

function reason(item, criteria) {
  if (Object.hasOwn(giftExtras, item.category)) return '';
  if (criteria.excludedCategories?.some(key => item.category === key ||
      liveCategoryPatterns[key]?.test(item.name) && !liveIrrelevantPatterns[key]?.test(item.name))) {
    return 'категория исключена из подбора';
  }
  const note = item.editNote || criteria.scentTerm || (criteria.giftScentEverywhere && criteria.giftScent) ||
    (item.category === criteria.focusCategory && criteria.focusNote);
  if (note && !matchesScent(item, note)) return 'в карточке нет нужной ноты';
  if (criteria.avoidedNotes?.length && isScentedProduct(item) && criteria.avoidedNotes.some(note => matchesScent(item, note))) {
    return 'в карточке указан нежелательный аромат';
  }
  if (criteria.ingredients?.length) {
    if (!item.ingredients?.length) return 'состав карточки не подтверждён';
    const published = item.ingredients.join(', ').toLowerCase().replace(/ё/g, 'е');
    for (const name of criteria.ingredients) {
      const equivalents = [name, ingredientAliases[name], ...Object.keys(ingredientAliases).filter(key => ingredientAliases[key] === name)];
      if (name === 'отдушка' || name === 'fragrance' || name === 'parfum') equivalents.push('parfum', 'fragrance', 'отдушка');
      if (equivalents.some(value => value && published.includes(value))) return 'в составе есть ' + name;
    }
  }
  if (criteria.fragrance && item.category !== 'makeupPouch' && !item.fragranceFree) return 'в карточке нет отметки «без отдушки»';
  const missingClaim = criteria.exclusionClaims?.find(claim=>!hasExclusionClaim(item,claim));
  if (missingClaim) return 'в карточке нет отметки «' + missingClaim + '»';
  if (criteria.male && /женск|для женщин/i.test(item.name)) return 'в карточке указан женский товар';
  if (!note && requiresRose(item.category, criteria) && !roseMention.test(item.name)) return 'в названии нет розы';
  if (criteria.referencePriceDirection && criteria.referencePrice) {
    const direction = criteria.referencePriceDirection;
    if (direction === 'more' && item.price <= criteria.referencePrice ||
        direction === 'less' && item.price >= criteria.referencePrice ||
        direction === 'at-most' && item.price > criteria.referencePrice) return 'цена отличается от заданного условия';
  }
  if (criteria.cheaper && item.category === 'cream' && item.price >= criteria.pastCreamPrice) return 'не дешевле сохранённого крема';
  return '';
}
function total(items) { return items.reduce((sum, item) => sum + item.price, 0); }
function fitsBudget(items, criteria) {
  return Boolean(criteria.literalSearch && criteria.budgetAssumed) || total(items) <= criteria.budget;
}
function calculate(criteria, catalog) {
  if (!criteria.categories.length) return {error:'Выберите хотя бы одну категорию.'};
  const maxItems = criteria.gift ? 4 : 3;
  if (criteria.categories.length > maxItems) return {error: criteria.gift
    ? 'Выберите не больше четырёх категорий для одного подарка.' : 'Выберите не больше трёх категорий для одной подборки.'};
  const pools = criteria.categories.map(category=>catalog.filter(item=>item.category===category));
  const candidates = pools.map(list=>list.filter(item=>!reason(item,criteria)));
  const blocked = candidates.findIndex(list=>!list.length);
  if (blocked!==-1) {
    const key = criteria.categories[blocked];
    const name = criteria.categoryNames?.[key] || categories[key];
    return {error:'Нет подходящих товаров в категории «'+name+'». Попробуйте уточнить запрос.'};
  }
  // Four categories multiply the search space. Keep the strongest matches and budget-friendly alternatives.
  const shortlists = candidates.length === 4 ? candidates.map(items => {
    const ranked = rankRecommendations(items.map(item => [item]), criteria).flat();
    const cheap = items.toSorted((a, b) => a.price - b.price).slice(0, 4);
    const scent = criteria.giftScent ? ranked.filter(item => matchesScent(item, criteria.giftScent)).slice(0, 2) : [];
    return [...new Set([...ranked.slice(0, 6), ...cheap, ...scent])];
  }) : candidates;
  const combinations = shortlists.reduce((sets,list)=>sets.flatMap(set=>list.map(item=>[...set,item])),[[]]);
  const distinctProducts = combinations.filter(items => new Set(items.map(productIdentity)).size === items.length);
  if (!distinctProducts.length) return {error: 'Для набора нужны разные товары.'};
  const relevant = criteria.giftScent && !criteria.giftScentPreferred ? distinctProducts.filter(items =>
    items.some(item => matchesScent(item, criteria.giftScent))) : distinctProducts;
  if (!relevant.length) return {error: 'В найденных наборах не удалось подтвердить нужный аромат.'};
  const lowestTotal = relevant.reduce((lowest, items) => Math.min(lowest, total(items)), Infinity);
  if (lowestTotal > criteria.budget) return {lowestTotal, error:'Минимальная сумма товаров без доставки — '+cash(lowestTotal)+'. Увеличьте бюджет или уберите категорию.'};
  const ranked = rankRecommendations(relevant.filter(items => fitsBudget(items, criteria)), criteria);
  const best = ranked[0];
  const bestIds = new Set(best.map(productIdentity));
  const different = items => items.filter(item => !bestIds.has(productIdentity(item))).length;
  const second = ranked.find(items => different(items) >= 2) || ranked.find(items => different(items) === 1);
  const title = criteria.priority === 'rating' && best.some(ratingValue) ? 'С высокими оценками'
    : total(best) === lowestTotal ? 'Экономнее' : 'По вашим условиям';
  const options = [{items:best,title}];
  if (second) options.push({items:second,title:total(second) < total(best) ? 'Экономнее' : 'Другой вариант'});
  return {options,pools,candidates,ranked,lowestTotal};
}
