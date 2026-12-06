// «Как играть»: a short step-by-step guide. Opens by itself on the first launch and from the «?» button in the HUD.
import {icon} from './icons.js';

const STEPS = [
  {ic: 'hammer', t: 'Куй артефакты', lines: [
    'Жми <b>КОВАТЬ</b> (или <kbd>Пробел</kbd>). Каждый удар собирает артефакт из 4 частей: <b>стихия · оружие · перк · индекс</b>.',
    'Чем выше ранги частей и чем больше совпадений — тем реже вещь: Базовый → Закалённый → <b style="color:#38bdf8">Редкий</b> → Эпический → Легендарный → Мифический.',
    'Тапай быстро: растёт <b>комбо</b> (больше кредитов) и греется <b>реактор</b>. На 100% — OVERDRIVE: кредиты ×3 и редкие вещи чаще. Каждый 5-й удар подряд — <b>Эхо-ковка</b>: +1 вариант на выбор.']},
  {ic: 'box', t: 'Арсенал и закалка', lines: [
    'Редкий и выше сами попадают в <b>Арсенал</b>. Сразу после этого появится золотая шкала — жми в <b>золотой зоне</b>: закалка даёт +25% мощи.',
    'Под новой вещью видно, что она даёт отряду: <b style="color:#4ade80">▲ +мощь</b> — вещь в деле, <b style="color:#ff8a9e">▼ слабее</b> — продай её одной кнопкой.',
    'Понравились части? Поставь <b>замок</b> на слот и жми «Перековать» — замкнутые части останутся.']},
  {ic: 'target', t: 'Отряд и Патруль', lines: [
    'Три самых сильных артефакта — это твой <b>отряд</b>.',
    'Отряд сам идёт по этапам в полоске <b>ПАТРУЛЬ</b> над кузницей и приносит кредиты, пока ты куёшь. Каждый 10-й этап — <b>босс</b>.',
    'Упёрся в «стену» — значит, нужна мощь посильнее: куй дальше, закаляй, улучшай.']},
  {ic: 'bolt', t: 'Куда тратить кредиты', lines: [
    '<b>Наковальня</b> (плашка внизу сцены) — выше шанс редких вещей: каждая ковка выбирает лучший из нескольких вариантов.',
    '<b>Шахта</b> (кнопка в кузне): бури жилы, клади руду в тигель и куй сам — мехи, заливка и ковка решают качество, до ×2 мощи.',
    '<b>Авто-молот</b> куёт сам, <b>Усилитель</b> даёт больше кредитов, <b>Реактор</b> быстрее разгоняет OVERDRIVE.',
    'В <b>Магазине</b> — контейнеры с сильными вещами. Новые <b>локации</b> (кнопка с замком вверху) дают оружие мощнее.']},
  {ic: 'swords', t: 'Арена и Разлом', lines: [
    '<b>Арена</b>: 10-секундные дуэли. Тапай, жми умения, лови Dead Eye — побеждай и поднимайся по лигам.',
    '<b>Рейд-босс</b>: бей, когда вокруг него горит <b style="color:#ff3d6e">красное кольцо</b>, — будет контрудар ×1.5. Пропустишь — отряд оглушён.',
    '<b>Разлом</b>: экспедиция из 5 узлов. Выбирай маршрут — риск или добыча. Осколки покупают вечные улучшения.']},
  {ic: 'medal', t: 'Квесты и награды', lines: [
    '<b>Контракты</b> и <b>достижения</b> дают кредиты и бонусы — заглядывай во вкладку «Квесты».',
    'Раз в сутки в Магазине бесплатная поставка.',
    '<b>Районы</b> (кнопка внизу справа): выбери сторону, захватывай кварталы операциями влияния — сеть копит кредиты, даже пока тебя нет.',
    'Прогресс сохраняется сам. Удачной ковки, мастер!']},
];

/** Show the guide. `onClose` runs once when the player closes it (any way). */
export function openHowTo(onClose = () => {}) {
  let i = 0, back = document.getElementById('cfHowTo');
  if (!back) { back = document.createElement('div'); back.id = 'cfHowTo'; back.className = 'v2-backdrop'; document.body.append(back); }
  const close = () => { back.classList.remove('open'); back.innerHTML = ''; document.removeEventListener('keydown', onKey); onClose(); };
  const go = n => { i = Math.max(0, Math.min(STEPS.length - 1, n)); render(); };
  const onKey = e => {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') go(i + 1);
    else if (e.key === 'ArrowLeft') go(i - 1);
  };
  const render = () => {
    const s = STEPS[i], last = i === STEPS.length - 1;
    back.innerHTML = `<div class="v2-modal howto" role="dialog" aria-modal="true" aria-labelledby="howtoTitle">
      <div class="v2-head"><span class="v2-lamp"></span><b>КАК ИГРАТЬ</b><span class="howto-n num">${i + 1}/${STEPS.length}</span>
        <button class="v2-x" data-howto="close" aria-label="Закрыть">✕</button></div>
      <div class="howto-ic">${icon(s.ic)}</div>
      <h2 id="howtoTitle" class="howto-t">${s.t}</h2>
      <ul class="howto-list">${s.lines.map(l => `<li>${l}</li>`).join('')}</ul>
      <div class="howto-dots" role="group" aria-label="Шаги">${STEPS.map((x, k) =>
        `<button class="${k === i ? 'on' : ''}" data-howto="${k}" aria-label="Шаг ${k + 1}: ${x.t}" ${k === i ? 'aria-current="step"' : ''}></button>`).join('')}</div>
      <div class="howto-nav">
        <button class="v2-btn v2-ghost" data-howto="prev" ${i ? '' : 'disabled'}>Назад</button>
        <button class="v2-btn v2-cyan" data-howto="${last ? 'close' : 'next'}">${last ? 'Играть!' : 'Дальше'}</button>
      </div>
      ${last ? '' : '<button class="howto-skip" data-howto="close">Пропустить</button>'}</div>`;
    back.querySelector('.howto-nav .v2-cyan')?.focus();
  };
  back.onclick = e => {
    const b = e.target.closest('[data-howto]');
    if (e.target === back) return close();
    if (!b) return;
    const a = b.dataset.howto;
    if (a === 'close') close(); else if (a === 'next') go(i + 1); else if (a === 'prev') go(i - 1); else go(+a);
  };
  document.addEventListener('keydown', onKey);
  back.classList.add('open');
  render();
}
