const form = document.getElementById('plantForm');
const statusMessage = document.getElementById('statusMessage');
const resultSection = document.getElementById('resultSection');

function getOfflineRecommendation(data) {
    const plants = [
        { id:'snake_plant', name:'Snake Plant (سانسيفيريا / جلد النمر)', description:'نبات داخلي يتحمل الإضاءة الضعيفة وقلة الري، مناسب للمبتدئين والمكاتب.', min:15, max:35, humidity:'low', light:'low', easy:true, safe:false, terms:['سانسيفيريا','جلد النمر','snake','قليل الري','قليلة الري','إضاءة ضعيفة','ظل','low light'] },
        { id:'pothos', name:'Pothos (بوتس / اللبلاب)', description:'نبات متدلٍ سريع النمو، يناسب الإضاءة غير المباشرة ويسهل الاعتناء به.', min:15, max:32, humidity:'medium', light:'indirect', easy:true, safe:false, terms:['بوتس','اللبلاب','متدلي','متدلية','متسلق','pothos','hanging','trailing'] },
        { id:'spider_plant', name:'Spider Plant (نبات العنكبوت)', description:'نبات داخلي سهل العناية ويناسب البيوت التي فيها حيوانات أليفة.', min:13, max:30, humidity:'medium', light:'indirect', easy:true, safe:true, terms:['العنكبوت','قطط','قطة','كلاب','كلب','حيوان أليف','آمن','آمنة','spider','pet safe','pet-friendly'] },
        { id:'aloe_vera', name:'Aloe Vera (صبار الألوفيرا)', description:'نبات عصاري يتحمل الشمس المباشرة والحر وقلة الماء، مناسب للشباك المشمس.', min:15, max:40, humidity:'low', light:'direct', easy:true, safe:false, terms:['ألوفيرا','صبار','شمس','مباشرة','حر','جفاف','aloe','sunny','succulent'] },
        { id:'peace_lily', name:'Peace Lily (زنبق السلام)', description:'نبات مزهر بأوراق لامعة، يفضل الرطوبة والإضاءة غير المباشرة.', min:18, max:30, humidity:'high', light:'indirect', easy:false, safe:false, terms:['زنبق السلام','زهور','مزهر','مزهره','رطوبة عالية','peace lily','flowering'] },
        { id:'areca_palm', name:'Areca Palm (نخيل الأريكا)', description:'نخيل زينة داخلي كبير، آمن للحيوانات الأليفة ويحب الإضاءة الساطعة غير المباشرة.', min:16, max:32, humidity:'medium', light:'indirect', easy:false, safe:true, terms:['أريكا','اريكا','نخيل','كبير','استوائي','areca','palm','قطط','كلاب','آمن','آمنة','حيوان أليف'] }
    ].filter((plant) => !data.pet_safe_only || plant.safe);
    if (!plants.length) return null;
    const text = data.user_need_text.toLocaleLowerCase();
    const humidityLabels = { low:['منخفضة','منخفض'], medium:['متوسطة','متوسط'], high:['مرتفعة','مرتفع'] };
    const lightLabels = { low:['ضعيفة','ضعيف','ظل'], indirect:['غير مباشرة','غير المباشرة','غير مباشر'], direct:['مباشرة','مباشر','شمس'] };
    const ranked = plants.map((plant) => {
        let climate = data.current_temp >= plant.min && data.current_temp <= plant.max
            ? 50 : Math.max(0, 50 - Math.min(Math.abs(data.current_temp - plant.min), Math.abs(data.current_temp - plant.max)) * 5);
        const reasons = [data.current_temp >= plant.min && data.current_temp <= plant.max
            ? `درجة الحرارة مناسبة له (من ${plant.min} إلى ${plant.max}°م).`
            : 'درجة الحرارة خارج مداه المثالي.'];
        if (plant.light === data.available_light) { climate += 30; reasons.push('الإضاءة المتاحة تطابق احتياجه.'); }
        else if (data.available_light === 'direct' && plant.light === 'indirect') { climate += 15; reasons.push('يفضل إضاءة غير مباشرة.'); }
        else if (data.available_light === 'indirect' && plant.light === 'low') { climate += 22; reasons.push('يتحمل الإضاءة غير المباشرة والضعيفة.'); }
        else { climate += 5; reasons.push('الإضاءة تختلف عن المستوى الذي يفضله.'); }
        if (plant.humidity === data.current_humidity) { climate += 20; reasons.push('مستوى الرطوبة مناسب له.'); }
        else { climate += 10; reasons.push('يفضل مستوى رطوبة مختلفًا.'); }
        const semantic = Math.min(100, 45 + plant.terms.filter((term) => text.includes(term)).length * 12
            + (humidityLabels[data.current_humidity] || []).filter((term) => text.includes(term)).length * (plant.humidity === data.current_humidity ? 6 : 0)
            + (lightLabels[data.available_light] || []).filter((term) => text.includes(term)).length * (plant.light === data.available_light ? 6 : 0));
        reasons.push(plant.easy ? 'مستوى العناية به سهل.' : 'يحتاج عناية متوسطة.');
        return { plant, climate, semantic, final_score:Math.round((.55 * climate + .45 * semantic) * 10) / 10, reasons };
    });
    ranked.sort((a, b) => b.final_score - a.final_score);
    const best = ranked[0];
    return { plant:best.plant.name, description:best.plant.description, final_score:best.final_score,
        climate_match:best.climate, semantic_match:best.semantic, pet_safe:best.plant.safe, reasons:best.reasons };
}

function showRecommendation(plant) {
    document.getElementById('plantName').textContent = plant.plant;
    document.getElementById('plantDescription').textContent = plant.description;
    document.getElementById('plantScore').textContent = `${plant.final_score}%`;
    const reasons = document.getElementById('plantReasons');
    reasons.replaceChildren(...plant.reasons.map((reason) => {
        const item = document.createElement('li');
        item.textContent = reason;
        return item;
    }));
    document.getElementById('petSafety').textContent = plant.pet_safe
        ? 'هذا النبات مدرج في قاعدة البيانات على أنه آمن للحيوانات الأليفة.'
        : 'هذا النبات غير مصنف على أنه آمن للحيوانات الأليفة.';
    resultSection.hidden = false;
}

// Parts of the result card that only the offline scoring fills in.
const scoreDetails = ['.score-row', '#resultSection h3', '#plantReasons', '#petSafety'].map((s) => document.querySelector(s));

// Asks Gemini (through api/gemini.php) to pick from the shop's real plants. Returns the reply text, or null on any failure.
async function getAiRecommendation(data) {
    const select = (id) => document.getElementById(id).selectedOptions[0].text;
    const message = `${data.user_need_text}\nدرجة حرارة المكان: ${data.current_temp}°م، الرطوبة: ${select('humidity')}، الإضاءة: ${select('light')}`
        + (data.pet_safe_only ? '، وأريد نباتًا آمنًا للقطط والكلاب فقط.' : '.');
    try {
        const res = await fetch('api/gemini.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message })
        });
        const json = await res.json();
        return json.status === 'success' ? json.reply : null;
    } catch {
        return null;
    }
}

function showAiRecommendation(reply) {
    document.getElementById('plantName').textContent = 'ترشيح المساعد الذكي ✦';
    const text = document.getElementById('plantDescription');
    text.textContent = reply;
    text.style.whiteSpace = 'pre-line';
    scoreDetails.forEach((el) => { el.style.display = 'none'; });
    resultSection.hidden = false;
}

const button = document.getElementById('recommendBtn');
const buttonLabel = button.innerHTML;

// While waiting for the AI: spinner + text on the button, and the form is locked.
function setLoading(on) {
    button.disabled = on;
    button.classList.toggle('loading', on);
    button.innerHTML = on ? '<span class="spinner" aria-hidden="true"></span> بندوّر لك على النبات المناسب...' : buttonLabel;
    form.setAttribute('aria-busy', on);
}

function scrollToResult(el) {
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
}

// Tries the AI first; if it is unavailable, the offline scoring below answers instead.
form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = {
        user_need_text: document.getElementById('userNeed').value.trim(),
        current_temp: Number(document.getElementById('temperature').value),
        current_humidity: document.getElementById('humidity').value,
        available_light: document.getElementById('light').value,
        pet_safe_only: document.getElementById('petSafeOnly').checked
    };
    setLoading(true);
    resultSection.hidden = true;
    statusMessage.classList.remove('error');
    statusMessage.hidden = true;
    const reply = await getAiRecommendation(payload);
    setLoading(false);
    if (reply) {
        showAiRecommendation(reply);
        scrollToResult(resultSection);
        return;
    }
    scoreDetails.forEach((el) => { el.style.display = ''; });
    document.getElementById('plantDescription').style.whiteSpace = '';
    const recommendation = getOfflineRecommendation(payload);
    statusMessage.hidden = !!recommendation;
    resultSection.hidden = true;
    if (recommendation) showRecommendation(recommendation);
    else {
        statusMessage.textContent = 'ملقيناش نبات مناسب للشروط دي. جرّب تغيّر الاختيارات.';
        statusMessage.classList.add('error');
    }
    scrollToResult(recommendation ? resultSection : statusMessage);
});
