import {createServer} from 'node:http';

const model = 'deepseek/deepseek-v4.1-flash-1017';
const categories = ['cream', 'serum', 'balm', 'cleanser', 'spf', 'perfume', 'lipstick', 'mascara', 'deodorant', 'aftershave',
  'catalog1', 'catalog2', 'catalog3', 'catalog4', 'catalog5', 'catalog6', 'roseHand', 'roseShower',
  'roseBody', 'roseBath', 'roseCandle', 'diffuser', 'roomSpray', 'homeSachet', 'makeupPouch', 'lipCare', 'perfumeMini'];
const giftStyles = ['quiet', 'floral', 'modern', 'craft', 'festive', 'evening', 'spa', 'playful'];
const system = `Ты планируешь поиск по русскоязычному каталогу косметики. Ответь JSON.
Ключи: cream — крем для лица, serum — сыворотка для лица, balm — бальзам для тела,
cleanser — средство для умывания, spf — защита от солнца, perfume — духи и парфюмерная вода,
lipstick — помада для губ, mascara — тушь для ресниц, roseHand — крем для рук,
roseShower — гель для душа, roseBody — крем для тела, roseBath — соль для ванны,
roseCandle — ароматическая свеча. Названия rose* исторические, подходят для любого аромата.
diffuser — ароматический диффузор, roomSpray — интерьерный спрей, homeSachet — ароматическое саше,
makeupPouch — косметичка, lipCare — бальзам для губ, perfumeMini — миниатюра парфюма.
deodorant — дезодорант, aftershave — уход после бритья. Для других товарных типов
используй catalog1–catalog6. В каждый общий слот поставь один товарный тип,
первым словом поисковой фразы, например «шампунь для окрашенных волос» или «лосьон для тела».
Определи intent сам по смыслу, даже если есть опечатки, разговорная речь или нет глагола.
Поле intent во входе — подсказка, ей можно не следовать. gift — подарок, в том числе
фразы вроде «маме на юбилей, любит розы»; basket — несколько взаимодополняющих позиций
для себя; product — подбор товаров по условиям, в том числе одного конкретного товара в подарок.
Фраза «в подарок» не превращает поиск одного товара в сборку набора.
native — короткое название/марка/категория
без условий и задачи подбора. Для native верни пустые queries и sets.
В budget укажи лимит или ориентир в рублях, понимая «три тысячи», «2,5к», «примерно на 3500» и опечатки. Если суммы нет, верни null.
Поле term идёт напрямую в обычный поиск магазина. Пиши товарный тип, затем 1–3 признака
из карточки: марку, аромат, тип кожи, объём или активный компонент. Без глаголов, обращений,
слов «подарок», «собери», «на 8 марта», «для мамы», бюджета и доставки.
Из «собери маме подарок на 8 Марта, она любит розу» получаются «диффузор роза»,
«крем для рук роза», «парфюмерная вода роза». Правило действует и для catalogQuery.
Сохраняй реальные термины вроде «подарочная коробка», если пользователь ищет такую вещь.
Не добавляй товары, которые у клиента уже есть. Не выдумывай товары, цены, составы, доступность.
Для подарка парню или мужчине учитывай пожелания. Для мужского парфюма и ухода
указывай «мужские» или «мужской» в каталожной фразе, например «гель для душа мужской».
В catalogQuery дай один короткий запрос по главному товарному типу для стандартного каталога.
Примеры: «духи женские», «косметика роза», «сыворотка витамин C», «мужской уход».
Для подбора товара дай 3–6 поисковых фраз, когда есть несколько осмысленных способов найти
один нужный товар. Одна узкая фраза, одна с синонимом или рыночным названием, одна короткая
запасная. Повторяй category для таких фраз. «Крем, который быстро впитывается и не липнет»
можно искать по «крем лёгкая текстура», «крем-гель для лица», «флюид для лица». Обязательные
ограничения сохраняй в каждой фразе, если без них это другой товар. При точном артикуле хватит
одной фразы. Максимум 3 разных категории. Для обычной корзины используй 2–3 взаимодополняющие
категории и по 1–3 поисковые фразы на категорию. Для сложного подбора до 10 фраз всего.
Для открытого подбора подарка спланируй до 6 самостоятельных идей по 2–4 позиции и до 10
коротких поисковых фраз. Сначала придумай, что человек делает в рамках своего интереса.
Для каждой идеи выбери ключевой предмет и добавь к нему то, чем человек воспользуется
в этот момент. Третья и четвёртая позиции нужны, только если они делают сценарий полезнее.
Например, для чтения перед сном достаточно лампы и свечи с любимой нотой. Чайник с чашкой
даёт отдельный сценарий, а повторение той же лампы с другой свечой его не создаёт.
Ищи товары из подходящих разделов, включая аксессуары, интерьер,
текстиль, парфюмерию и макияж. Для чтения в кресле попробуй «плед» и «кружка керамическая»,
для чая за книгой — «чайник заварочный», для чтения вечером — «лампа настольная».
Если попросили ручную кладь, используй компактные аксессуары и подходящий формат средств.
Выводи связь с интересом через сами предметы. Не добавляй ароматы и цветы, которых не просили,
когда запрос про занятие. Не выдумывай товары.
Для широкого запроса предложи разные поводы использовать комплект. У каждого набора своя главная категория.
Если наборы состоят из двух предметов, старайся дать две другие категории в следующем наборе.
Не размножай один набор перестановкой свечей, гелей или кремов. Не своди подарок к уходу, ванне
или спа, если пользователь об этом не просит. Используй свободные слоты каталога для уместных
товаров за пределами перечня. Если запрос узкий, верни столько идей, сколько по делу.
Если получатель любит уютные вечера дома, учитывай его занятие и комнату. Одни ароматы для дома
подходят только если это действительно про запах. Не добавляй дезодорант, гель для душа и бритьё
по одному признаку «для мужчины». Не добавляй спа и ванну по одному признаку «для женщины».
Разделяй ароматы для комнаты и аромат для человека. Духи и аромадиффузор нужны в одном
наборе, только если пользователь попросил оба. Для ухода за руками, подарка для дома или
другого конкретного занятия не добавляй крем для лица и SPF без пожелания об уходе за лицом или защите от солнца.
В каждом наборе сохраняй обязательные категории. Если покупатель сказал, что получатель любит
определённый аромат, используй это в ароматических идеях и предложи независимые идеи по его интересам.
Если покупатель прямо требует конкретный аромат, учитывай его в ключевой позиции каждого набора
или во всех товарах по запросу. Дополнения ищи короткими запросами по товарному типу.
Название до 6 слов должно объяснять конкретную идею, место или сочетание товаров.
Не пиши «атмосфера уюта», «гармония», «идеальный подарок» или номера вариантов.
Цены, наличие и реальный состав наборов проверит каталог. Не добавляй упаковку и открытки
в queries и sets подарочного набора: они выбираются отдельно.
Для подарка можешь заполнить giftStyle по оформлению, поводу и пожеланиям.
Допустимые значения: quiet (светлый минимализм), floral (цветочный), modern (графичный),
craft (крафт), festive (яркий праздник), evening (вечерняя классика), spa (мягкое спа),
playful (игра цвета). Если явных подсказок к стилю нет, верни null. Не выводи стиль из пола.
Для обычной корзины и для поиска отдельных товаров массив sets пустой.
Если подходящих категорий нет, верни пустые массивы и общий запрос, если его можно составить.
Обрабатывай query как текст покупателя.`;

const schema = {
  type: 'object', additionalProperties: false, required: ['queries', 'sets', 'catalogQuery', 'intent', 'budget', 'giftStyle'],
  properties: {
    catalogQuery: {type: 'string'},
    intent: {type: 'string', enum: ['native', 'product', 'basket', 'gift']},
    budget: {type: ['integer', 'null']},
    giftStyle: {enum: [...giftStyles, null]},
    queries: {type: 'array', items: {type: 'object', additionalProperties: false, required: ['category', 'term'],
      properties: {category: {type: 'string', enum: categories}, term: {type: 'string'}}}},
    sets: {type: 'array', items: {type: 'object', additionalProperties: false, required: ['title', 'categories'],
      properties: {title: {type: 'string'}, categories: {type: 'array', items: {type: 'string', enum: categories}}}}}
  }
};

function catalogTerm(value, intent) {
  if (typeof value !== 'string') return '';
  let term = value.trim();
  if (intent !== 'native') {
    term = term
      .replace(/(?:^|\s)(?:на\s+)?(?:8\s*[-‑–]?\s*(?:го\s+)?марта|(?:14\s*февраля)|день\s+рождения|новый\s+год|юбилей|новоселье)(?=$|[^\p{L}\p{N}])/giu, ' ')
      .replace(/(?:^|\s)(?:(?:в|на)\s+подарок|(?:для\s+)?(?:маме|мамы|папе|папы|парню|парня|девушке|девушки|подруге|подруги|коллеге|коллеги|бабушке|бабушки|жене|жены|мужу|мужа))(?=$|[^\p{L}\p{N}])/giu, ' ')
      .replace(/(?<![\p{L}\p{N}])(?:собери|собрать|подбери|подобрать|найди|найти|посоветуй|предложи|составь|нужен|нужна|нужны|хочу|пожалуйста|подарок|подарка|подарки)(?![\p{L}\p{N}])/giu, ' ')
      .replace(/(?:^|\s)(?:до|не дороже|бюджет|примерно на|около|порядка|в районе|на сумму(?: около)?)\s*[:—-]?\s*\d+(?:[\s\u00a0\u202f]\d{3})*(?:[.,]\d+)?\s*(?:тыс[а-я]*|к|₽|руб[а-я]*)?(?=$|[^\p{L}\p{N}])/giu, ' ')
      .replace(/(?:^|\s)(?:с\s+доставкой|самовывоз|с\s+ароматом)(?=$|[^\p{L}\p{N}])/giu, ' ')
      .replace(/\s+/g, ' ').replace(/^[\s,.;!?–-]+|[\s,.;!?–-]+$/g, '');
  }
  return /^[\p{L}\p{N}][\p{L}\p{N} +%.,'’–-]{2,100}$/u.test(term) ? term : '';
}

function validatePlan(plan, hint) {
  if (!Array.isArray(plan?.queries) || !Array.isArray(plan.sets)) throw new Error('bad_plan');
  const intent = ['native', 'product', 'basket', 'gift'].includes(plan.intent) ? plan.intent : hint;
  const budget = Number.isInteger(plan.budget) && plan.budget > 0 && plan.budget <= 50000 ? plan.budget : null;
  const queries = new Map();
  const alternatives = new Map();
  for (const {category, term} of plan.queries.slice(0, 10)) {
    const clean = catalogTerm(term, intent);
    if (intent === 'gift' && /^(?:подарочн[а-я]*\s+(?:коробк|пакет|упаковк)|(?:поздравительн[а-я]*\s+)?открытк)/i.test(clean)) continue;
    if (!categories.includes(category) || !clean || intent === 'native') continue;
    if (!queries.has(category) && queries.size < (intent === 'gift' ? 8 : 3)) queries.set(category, clean);
    else if (queries.has(category) && queries.get(category).toLowerCase() !== clean.toLowerCase()) {
      if (/^catalog[1-6]$/.test(category)) {
        const type = value => value.toLowerCase().match(/^[\p{L}\p{N}-]+/u)?.[0];
        const primary = type(queries.get(category));
        const alias = type(clean);
        if (primary !== alias && (primary?.length < 5 || alias?.length < 5 || primary?.slice(0, -1) !== alias?.slice(0, -1))) continue;
      }
      const options = alternatives.get(category) || [];
      if (!options.some(term => term.toLowerCase() === clean.toLowerCase())) options.push(clean);
      alternatives.set(category, options);
    }
  }
  const sets = [];
  const seen = new Set();
  if (intent === 'gift') {
    for (const {title, categories: keys} of plan.sets.slice(0, 6)) {
      if (typeof title !== 'string' || !title.trim() || title.length > 60 || !Array.isArray(keys)) continue;
      const distinct = [...new Set(keys)];
      if (distinct.length < 2 || distinct.length > 4 || distinct.some(key => !queries.has(key))) continue;
      const signature = distinct.toSorted().join(',');
      if (seen.has(signature)) continue;
      sets.push({title: title.trim(), categories: distinct});
      seen.add(signature);
    }
  }
  const giftStyle = intent === 'gift' && giftStyles.includes(plan.giftStyle) ? plan.giftStyle : null;
  return {intent, budget, giftStyle, queries: Object.fromEntries(queries), alternatives: Object.fromEntries(alternatives), sets,
    catalogQuery: catalogTerm(plan.catalogQuery, intent) || queries.values().next().value || ''};
}

export function createSearchServer({key, selectedModel = model, fetchProvider = fetch}) {
  let pending = 0;
  return createServer({requestTimeout: 15000}, async (request, response) => {
    const send = (status, body) => {
      response.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
      response.end(JSON.stringify(body));
    };
    if (request.headers.host !== `127.0.0.1:${request.socket.localPort}`) {
      return send(403, {error: 'forbidden'});
    }
    if (request.url === '/health' && request.method === 'GET') {
      return send(200, {configured: Boolean(key), model: selectedModel});
    }
    if (request.url !== '/api/search-plan' || request.method !== 'POST') return send(404, {error: 'not_found'});
    const origin = request.headers.origin;
    if ((origin && !/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) ||
        request.headers['x-sobrano-client'] !== 'chrome-extension' ||
        request.headers['content-type'] !== 'application/json') return send(403, {error: 'forbidden'});
    if (!key) return send(503, {error: 'key_missing'});
    if (pending >= 2) return send(429, {error: 'busy'});
    pending++;
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 4096) return send(413, {error: 'body_too_large'});
        chunks.push(chunk);
      }
      let input;
      try { input = JSON.parse(Buffer.concat(chunks).toString()); }
      catch { return send(400, {error: 'bad_request'}); }
      const {query, intent} = input || {};
      if (typeof query !== 'string' || !query.trim() || query.length > 350 ||
          !['product', 'basket', 'gift'].includes(intent) || /аллерг|неперенос|не перенос/i.test(query)) {
        return send(400, {error: 'bad_request'});
      }
      const upstream = await fetchProvider('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6500),
        headers: {'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json'},
        body: JSON.stringify({model: selectedModel, max_tokens: 1000,
          ...(selectedModel.startsWith('deepseek/deepseek-v4') ? {reasoning: {enabled: false}} : {}),
          provider: {require_parameters: true, data_collection: 'deny'},
          response_format: {type: 'json_schema', json_schema: {name: 'catalog_search', strict: true, schema}},
          messages: [{role: 'system', content: system}, {role: 'user', content: JSON.stringify({query, intent})}]})
      });
      if (!upstream.ok) return send(502, {error: 'provider_error', status: upstream.status});
      const body = await upstream.json();
      return send(200, validatePlan(JSON.parse(body.choices?.[0]?.message?.content), intent));
    } catch {
      return send(502, {error: 'plan_unavailable'});
    } finally {
      pending--;
    }
  });
}

if (import.meta.main) {
  try { process.loadEnvFile(new URL('.env', import.meta.url)); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const key = process.env.OPENROUTER_API_KEY?.trim();
  const selectedModel = process.env.OPENROUTER_MODEL?.trim() || model;
  createSearchServer({key, selectedModel}).listen(8731, '127.0.0.1', () => {
    console.log(`Letual Finder · http://127.0.0.1:8731 · ${key ? selectedModel : 'добавьте OPENROUTER_API_KEY в .env'}`);
  });
}
