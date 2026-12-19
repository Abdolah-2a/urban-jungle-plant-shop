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

// The recommendation runs entirely in the browser (no server needed).
form.addEventListener('submit', (event) => {
    event.preventDefault();
    const payload = {
        user_need_text: document.getElementById('userNeed').value.trim(),
        current_temp: Number(document.getElementById('temperature').value),
        current_humidity: document.getElementById('humidity').value,
        available_light: document.getElementById('light').value,
        pet_safe_only: document.getElementById('petSafeOnly').checked
    };
    const recommendation = getOfflineRecommendation(payload);
    statusMessage.hidden = !!recommendation;
    resultSection.hidden = true;
    if (recommendation) showRecommendation(recommendation);
    else {
        statusMessage.textContent = 'ملقيناش نبات مناسب للشروط دي. جرّب تغيّر الاختيارات.';
        statusMessage.classList.add('error');
    }
});
