const ED = window.EDITION || { id: 'retirement' };
document.body.dataset.edition = ED.id;
const $ = id => document.getElementById(id),
    inputs = [...document.querySelectorAll('input,select')],
    ids = inputs.map(x => x.id),
    def = Object.fromEntries(ids.filter(id => id !== 'syncPassphrase').map(id => [id, $(id).type === 'checkbox' ? $(id).checked : $(id).value]));
const persistIds = ids.filter(id => !['file', 'password'].includes($(id).type) && !id.startsWith('qs'));
const APP_VERSION = '5.9';
const TRY = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'TRY',
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }),
    AUD = new Intl.NumberFormat('en-AU', {
        style: 'currency',
        currency: 'AUD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    });
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'),
    // Accepts 1,300,000 / 1.300.000 / 1.300.000,50 / 36,5 / 1234.56
    pm = v => {
        let s = String(v).replace(/[^\d.,-]/g, '');
        const d = s.lastIndexOf('.'),
            c = s.lastIndexOf(',');
        if (d > -1 && c > -1) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
        else if (c > -1) s = (s.split(',').length === 2 && /,\d{1,2}$/.test(s)) ? s.replace(',', '.') : s.replace(/,/g, '');
        else if (d > -1 && ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s))) s = s.replace(/\./g, '');
        return Number(s) || 0
    },
    m = id => pm($(id).value),
    n = id => parseFloat($(id).value) || 0,
    row = (a, b) => `<div class="row"><span>${a}</span><strong>${b}</strong></div>`;

// v5.6: today's date in Türkiye as YYYY-MM-DD. toISOString() uses UTC, which is still "yesterday" in Türkiye until 03:00.
function todayTR() {
    try {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(x => [x.type, x.value]));
        if (p.year && p.month && p.day) return `${p.year}-${p.month}-${p.day}`
    } catch (e) {}
    return new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10) // Türkiye is UTC+3 all year
}

function fmtEn(e) {
    if (e.classList.contains('foreignMoney')) return pm(e.value).toLocaleString('en-AU', {
        maximumFractionDigits: 2
    });
    return e.classList.contains('audMoney') ? AUD.format(pm(e.value)) : TRY.format(pm(e.value))
}

function fmt(e) {
    e.value = loc(fmtEn(e))
}

// Re-show money fields in the active language's number style (skips the field being typed in)
function locInputs() {
    document.querySelectorAll('input.money,input.foreignMoney').forEach(e => {
        if (e !== document.activeElement && e.value.trim()) fmt(e)
    })
}

function save() {
    localStorage.setItem('rcc-v40', JSON.stringify(Object.fromEntries(persistIds.map(id => [id, $(id).type === 'checkbox' ? $(id).checked : $(id).value]))))
}

function load() {
    try {
        const d = JSON.parse(localStorage.getItem('rcc-v40'));
        if (d) persistIds.forEach(id => d[id] !== undefined && ($(id).type === 'checkbox' ? $(id).checked = d[id] : $(id).value = d[id]))
    } catch (e) {}
}

function lock() {
    const x = $('baselineLocked').checked;
    $('baselineFields').disabled = x;
    $('lockLabel').textContent = x ? 'locked' : 'unlocked'
}

// Inflation figures are floored at -50%: a fall of 100% or more would divide by zero, and is not a real-world input.
const inflPct = id => Math.max(n(id), -50),
    cumFactor = () => 1 + inflPct('cumInflation') / 100;

function model() {
    let cumSource = 'manual';
    if ($('autoCum').checked) {
        if (n('baseCpi') > 0 && n('latestCpi') > 0) {
            $('cumInflation').value = ((n('latestCpi') / n('baseCpi') - 1) * 100).toFixed(2);
            cumSource = 'index'
        } else if ($('baselineDate').value) {
            // Fallback: compound the annual CPI over the time since the baseline date
            const yrs = Math.max(0, (Date.now() - new Date($('baselineDate').value + 'T00:00:00')) / (365.25 * 864e5));
            $('cumInflation').value = ((Math.pow(1 + inflPct('inflation') / 100, yrs) - 1) * 100).toFixed(2);
            cumSource = 'estimate'
        }
    }
    const monthly = [...document.querySelectorAll('.expense')].reduce((s, e) => s + pm(e.value) / (e.classList.contains('annual') ? 12 : 1), 0),
        annual = monthly * 12,
        funds = m('fundsAud') * n('initialRate'),
        uses = m('purchaseApartment') + m('purchaseVehicle') + m('purchaseFurnishings') + m('purchaseInvestment') + m('setupCosts') + m('cashReserve'),
        proposed = Math.max(funds - uses, 0),
        goldValue = n('goldGrams') > 0 && n('goldUsdOz') > 0 ? n('goldGrams') / 31.1034768 * n('goldUsdOz') * Math.max(n('usdTry'), 0) : m('gold'),
        personal = m('apartment') + m('investment'), // vehicle and furnishings only lose value, so they are not counted as wealth
        // v5.8: USD ETFs count as investable capital (and bEtf in the baseline), like USD holdings
        invest = m('deposits') + m('currentCash') + goldValue + m('usdHoldings') * Math.max(n('usdTry'), .0001) + m('etfUsd') * Math.max(n('usdTry'), .0001),
        total = personal + invest,
        bp = m('bApartment') + m('bInvestment'),
        bi = m('bDeposits') + m('bCash') + m('bGold') + m('bUsd') * Math.max(n('usdBase'), .0001) + m('bEtf') * Math.max(n('usdBase'), .0001),
        factor = cumFactor(),
        totalPpi = bp + bi > 0 ? total / ((bp + bi) * factor) * 100 : 0,
        invPpi = bi > 0 ? invest / (bi * factor) * 100 : 0,
        netRate = n('depositRate') * (1 - n('withholding') / 100),
        termDays = $('depositTerm').value === 'custom' ? Math.max(1, n('customTermDays')) : Math.max(1, n('depositTerm')),
        dayBasis = Math.max(1, n('dayCountBasis')),
        termInterest = m('deposits') * netRate / 100 * termDays / dayBasis,
        annualInterest = m('deposits') * netRate / 100 * 365 / dayBasis,
        monthlyInterest = $('includeInterest').checked ? annualInterest / 12 : 0,
        // v5.6 safe spending: only the interest left after inflation can be spent without the deposit losing buying power
        inflationCost = m('deposits') * Math.max(0, inflPct('inflation')) / 100,
        safeAnnualInterest = Math.max(0, annualInterest - inflationCost),
        safeMonthlyInterest = $('includeInterest').checked ? safeAnnualInterest / 12 : 0,
        // ---- v5.8 MilitarySuper (MSBS) and USD ETFs ----
        audTryNow = Math.max(n('audTry'), 0),
        usdTryNow = Math.max(n('usdTry'), .0001),
        superChoice = $('superChoice').value,
        superCashPct = Math.min(50, Math.max(0, n('superCashPct'))), // CSC: at least 50% must be taken as pension when the benefit is split
        pensionTax = Math.min(100, Math.max(0, n('superTax'))) / 100,
        lumpCost = Math.min(100, Math.max(0, n('superLumpCost'))) / 100,
        superStarted = !$('superStart').value || todayTR() >= $('superStart').value,
        etfRateUsed = Math.max(0, $('etfMethod').value === 'div' ? n('etfYield') : n('etfRate')),
        etfNet = 1 - Math.min(100, Math.max(0, n('etfTax'))) / 100,
        etfTry = m('etfUsd') * usdTryNow,
        etfMonthlyTry = etfTry * etfRateUsed / 100 * etfNet / 12,
        // share of a lump sum that can be spent safely each year, by where it goes
        lumpRate = ({
            etf: etfRateUsed / 100 * etfNet,
            deposit: Math.max(0, netRate * 365 / dayBasis - Math.max(0, inflPct('inflation'))) / 100,
            aud: Math.max(0, n('superAudRate') - n('superCpi')) / 100
        })[$('superLumpTo').value] || 0,
        superOpt = frac => {
            const pAud = m('superPension') * frac * (1 - pensionTax),
                lumpAud = m('superBalance') * (1 - frac) * (1 - lumpCost),
                lumpTry = lumpAud * audTryNow * lumpRate / 12;
            return { pAud, pTry: pAud * audTryNow, lumpAud, lumpTry, total: pAud * audTryNow + lumpTry, widow: pAud * .67 * audTryNow }
        },
        superOpts = { pension: superOpt(1), lump: superOpt(0), both: superOpt(1 - superCashPct / 100) },
        pensionFrac = superChoice === 'pension' ? 1 : superChoice === 'both' ? 1 - superCashPct / 100 : 0,
        pensionAudNet = m('superPension') * pensionFrac * (1 - pensionTax),
        pensionTry = superStarted ? pensionAudNet * audTryNow : 0,
        // The lump sum is NOT counted in today's figures. When it arrives, record it as ETFs (new money) or as a top-up, so it is counted once.
        superLumpAud = superChoice === 'lump' || superChoice === 'both' ? m('superBalance') * (1 - pensionFrac) * (1 - lumpCost) : 0,
        wifeCounted = m('wifeIncome') * Math.min(100, Math.max(0, n('wifeShare'))) / 100,
        cashIn = wifeCounted + m('otherIncome') + m('rentalIncome') + monthlyInterest + pensionTry + etfMonthlyTry,
        surplus = cashIn - monthly,
        safeCashIn = cashIn - monthlyInterest + safeMonthlyInterest,
        safeSurplus = safeCashIn - monthly,
        roll = surplus > 0 ? surplus * Math.min(100, Math.max(0, n('rollPercent'))) / 100 : 0,
        drawdown = surplus < 0 ? -surplus : 0,
        real = ((1 + netRate / 100) / (1 + inflPct('inflation') / 100) - 1) * 100,
        fx = [
            ['USD', n('usdTry'), n('usdBase')],
            ['AUD', n('audTry'), n('initialRate')] // v5.8: shown for information; the currency factor still uses USD only
        ].map(x => ({
            name: x[0],
            change: x[2] ? (x[1] / x[2] - 1) * 100 : 0,
            // TRY's loss against the currency AFTER removing cumulative inflation (real terms)
            real: x[2] ? ((x[1] / x[2]) / factor - 1) * 100 : 0
        })),
        weak = fx[0].real >= 5 ? 1 : 0,
        goldOz = $('goldUnit').value === 'g' ? Math.max(0, n('goldQuantity')) / 31.1034768 : Math.max(0, n('goldQuantity')),
        goldSpotUsd = goldOz * Math.max(0, n('goldUsdOz')),
        goldSpotTry = goldSpotUsd * Math.max(n('usdTry'), 0),
        goldTotalTry = goldSpotTry * (1 + (Math.max(0, n('goldPremium')) + Math.max(0, n('goldFees'))) / 100),
        depositUsd = m('deposits') / Math.max(n('usdTry'), .0001),
        // original baseline deposit at the baseline rate, plus each top-up at the USD/TRY rate of the day it arrived
        // (v5.8: new money put straight into ETFs never touched the deposit, so it is left out)
        depLog = topups().filter(t => t.kind !== 'add'),
        openingDepositUsd = Math.max(0, m('bDeposits') - depLog.reduce((a, t) => a + t.try / t.f, 0)) / Math.max(n('usdBase'), .0001) + depLog.reduce((a, t) => a + (t.usd > 0 ? t.try / t.usd : 0), 0),
        depositTryChange = m('bDeposits') > 0 ? (m('deposits') / m('bDeposits') - 1) * 100 : 0,
        depositUsdChange = openingDepositUsd > 0 ? (depositUsd / openingDepositUsd - 1) * 100 : 0,
        usdBreakEvenRate = openingDepositUsd > 0 ? m('deposits') / openingDepositUsd : 0,
        stressRate = n('usdTryStress'),
        stressValid = stressRate >= 1 && stressRate <= 1000,
        stressDepositUsd = stressValid ? m('deposits') / stressRate : null,
        stressMaturityUsd = stressValid ? (m('deposits') + termInterest) / stressRate : null,
        stressUsdChange = stressValid && openingDepositUsd > 0 ? (stressDepositUsd / openingDepositUsd - 1) * 100 : null,
        stressMaturityChange = stressValid && openingDepositUsd > 0 ? (stressMaturityUsd / openingDepositUsd - 1) * 100 : null,
        tryDepositShare = invest > 0 ? m('deposits') / invest * 100 : 0,
        usdHoldingTry = m('usdHoldings') * Math.max(n('usdTry'), .0001),
        usdSafetyShare = invest > 0 ? usdHoldingTry / invest * 100 : 0,
        usdSafetyGapTry = Math.max(invest * Math.max(0, n('usdSafetyTarget')) / 100 - usdHoldingTry, 0);
    return {
        usdReal: fx[0].real,
        goldValue,
        drawdown,
        cumSource,
        monthly,
        annual,
        funds,
        uses,
        proposed,
        personal,
        invest,
        total,
        bp,
        bi,
        totalPpi,
        invPpi,
        netRate,
        termDays,
        dayBasis,
        annualInterest,
        termInterest,
        monthlyInterest,
        safeAnnualInterest,
        safeMonthlyInterest,
        cashIn,
        safeCashIn,
        wifeCounted,
        surplus,
        safeSurplus,
        roll,
        real,
        fx,
        weak,
        goldOz,
        goldSpotUsd,
        goldSpotTry,
        goldTotalTry,
        depositUsd,
        openingDepositUsd,
        depositTryChange,
        depositUsdChange,
        usdBreakEvenRate,
        stressRate,
        stressValid,
        stressDepositUsd,
        stressMaturityUsd,
        stressUsdChange,
        stressMaturityChange,
        tryDepositShare,
        usdHoldingTry,
        usdSafetyShare,
        usdSafetyGapTry,
        etfTry,
        etfMonthlyTry,
        etfRateUsed,
        superChoice,
        superCashPct,
        superStarted,
        superOpts,
        pensionAudNet,
        pensionTry,
        superLumpAud,
        lumpRate
    }
}

// TL deposit withholding by term, as at December 2026 (17.5% up to 6 months, 15% up to 1 year, 10% beyond). Check your bank.
function stopajFor(days) { return days <= 180 ? 17.5 : days <= 365 ? 15 : 10 }
function termDaysNow() { return $('depositTerm').value === 'custom' ? n('customTermDays') : n('depositTerm') }
function renewal() {
    const s = $('depositStart').value,
        d = termDaysNow();
    if (!s || !(d > 0)) return null;
    const date = new Date(s + 'T00:00:00'),
        today = new Date(todayTR() + 'T00:00:00');
    date.setDate(date.getDate() + Math.round(d));
    return { date, days: Math.round((date - today) / 864e5) }
}
let qsDismissed = () => { try { return localStorage.getItem('rcc-qs') === '1' } catch (e) { return false } };

function budgetCards(x) {
    $('bkIncome').textContent = TRY.format(x.cashIn);
    $('bkSpend').textContent = TRY.format(x.monthly);
    $('bkLeftLabel').textContent = x.surplus >= 0 ? 'Left over each month' : 'Shortfall each month';
    $('bkLeft').textContent = TRY.format(Math.abs(x.surplus));
    $('bkLeft').classList.toggle('neg', x.surplus < 0);
    $('bkRate').classList.toggle('neg', x.surplus < 0);
    $('bkRate').textContent = x.cashIn > 0 ? `${Math.round(x.surplus / x.cashIn * 100)}%` : '—';
    $('intKpi').textContent = TRY.format(x.annualInterest / 12);
    $('savKpi').textContent = TRY.format(m('deposits'));
    $('savNote').textContent = x.monthly > 0 && m('deposits') > 0 ? `${(m('deposits') / x.monthly).toFixed(1)} months of spending` : '—';
    const rows = [...document.querySelectorAll('.expense')].map(e => {
            let name = '';
            for (const nd of e.closest('label').childNodes)
                if (nd.nodeType === 3 && nd.nodeValue.trim()) { name = (nd.__en !== undefined ? nd.__en : nd.nodeValue).trim(); break }
            return [name, pm(e.value) / (e.classList.contains('annual') ? 12 : 1)]
        }).filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]),
        tot = rows.reduce((a, r) => a + r[1], 0);
    $('breakdown').innerHTML = rows.length ? rows.slice(0, 8).map(([name, v]) => `<div class="bar-row"><span>${esc(name)}</span><progress max="100" value="${(v / tot * 100).toFixed(1)}"></progress><strong>${TRY.format(v)}</strong></div>`).join('') : '<p class="note">Add your monthly costs under Money → Expenses to see where the money goes.</p>'
}

function familyQuick() {
    const income = pm($('qsIncome').value),
        spend = pm($('qsExpenses').value),
        savings = pm($('qsSavings').value);
    if (!(income > 0 || spend > 0 || savings > 0)) return alert('Enter at least your monthly income, your monthly costs or your savings.');
    $('otherIncome').value = TRY.format(income);
    document.querySelectorAll('#expenses .expense').forEach(e => e.value = '0');
    $('other').value = TRY.format(spend);
    $('deposits').value = TRY.format(savings);
    if (n('qsDeposit') > 0) $('depositRate').value = n('qsDeposit');
    $('viewMode').value = savings > 0 ? 'interest' : 'budget';
    try { localStorage.setItem('rcc-qs', '1') } catch (e) {}
    calc();
    show('dashboard')
}

// names shown in the entries list for money moved out of the deposit into gold, dollars or ETFs
const OUT_NAMES = { gold: 'gold', usd: 'US dollars', etf: 'USD ETFs' };
const dateAU = v => new Date(v + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });

// v5.8: pension and ETF lines shown under "Monthly cash income"
function incomeRows(x, r = row) {
    const pending = ['pension', 'both'].includes(x.superChoice) && !x.superStarted && x.pensionAudNet > 0;
    return (x.pensionTry > 0 ? r('Super pension, after tax', TRY.format(x.pensionTry)) : '') + (pending ? r('Super pension starts', dateAU($('superStart').value)) : '') + (x.etfMonthlyTry > 0 ? r('USD ETFs, safe amount', TRY.format(x.etfMonthlyTry)) : '')
}

const SUPER_NAMES = { compare: 'Not decided: compare only', pension: 'Indexed pension', lump: 'Lump sum', both: 'Both (part pension, part cash)' };

// v5.8: Money → Super & ETFs page
function renderSuper(x) {
    const so = x.superOpts,
        dest = { etf: 'USD ETFs', deposit: 'the lira deposit', aud: 'AUD savings' }[$('superLumpTo').value] || 'USD ETFs',
        bal = m('superBalance'),
        pen = m('superPension'),
        pending = ['pension', 'both'].includes(x.superChoice) && !x.superStarted && x.pensionAudNet > 0;
    $('superResult').innerHTML = bal > 0 || pen > 0 ? '<h3>Options compared: safe spending per month, in today’s lira</h3>' +
        (pen > 0 ? '' : '<p class="note">⚠ Enter the pension from CSC’s i-Estimator to compare the options.</p>') +
        row('Indexed pension', TRY.format(so.pension.total)) +
        row(`Lump sum into ${dest}`, TRY.format(so.lump.total)) +
        row(`Both: ${x.superCashPct}% as cash, the rest as pension`, TRY.format(so.both.total)) +
        (pen > 0 && bal > 0 ? row('Pension per year, as a share of the balance', (pen * 12 / bal * 100).toFixed(1) + '%') : '') +
        (pen > 0 ? row('Sevilay’s pension if you die first (67%)', TRY.format(so.pension.widow)) : '') +
        row('Lump sum after tax and costs', AUD.format(so.lump.lumpAud)) +
        row('Counted in your plan now', x.superChoice === 'compare' ? 'Nothing: compare only' : x.pensionTry > 0 ? TRY.format(x.pensionTry) : pending ? `From ${dateAU($('superStart').value)}` : '—') +
        '<p class="note">The pension is paid in AUD and rises with Australian CPI, so it buys more lira if the lira falls. Lump-sum figures count only what can be spent safely: the ETF withdrawal rate or dividends, the deposit’s interest left after inflation, or AUD interest above Australian CPI. All figures use the tax rates you entered.</p>' +
        '<p class="note">When the lump sum arrives, record it under Buy USD ETFs as new money, or as a top-up in Capital setup, so it is counted once.</p>' : '<p class="note">Enter your super balance and the pension from CSC’s i-Estimator to compare the options.</p>';
    $('etfResult').innerHTML = row('ETF holdings in lira', TRY.format(x.etfTry)) + row('Rate used', `${x.etfRateUsed.toFixed(1)}% a year`) + row('Counted towards safe spending, per month', TRY.format(x.etfMonthlyTry)) +
        '<p class="note">Many US ETFs pay only about 1 to 1.5% a year in dividends. The withdrawal rate assumes you sell a small part each year. Market growth is not counted: update the market value from time to time.</p>'
}

function calc() {
    $('withholding').readOnly = $('autoStopaj').checked;
    if ($('autoStopaj').checked) $('withholding').value = stopajFor(termDaysNow());
    const x = model(),
        ren = renewal(),
        hasDep = m('deposits') > 0;
    $('quickSetup').hidden = !((ED.id === 'family' ? x.monthly + x.cashIn + m('deposits') <= 0 : x.bi <= 0) && !qsDismissed());
    $('goldOzNote').textContent = n('goldGrams') > 0 ? `= ${(n('goldGrams') / 31.1034768).toFixed(2)} troy oz` : '';
    const over = Math.max(x.uses - x.funds, 0);
    const tl = topups();
    $('topupList').innerHTML = tl.length ? tl.map(t => t.kind === 'add' ? row(`${esc(t.date)}: new money into ${esc(OUT_NAMES[t.what] || t.what)}`, TRY.format(t.try)) : t.kind === 'out' ? row(`${esc(t.date)}: ${esc(OUT_NAMES[t.what] || t.what)} bought`, '−' + TRY.format(-t.try)) : row(`${esc(t.date)}: ${AUD.format(t.aud)} at ${t.rate}`, TRY.format(t.try))).join('') + row('Total received after the baseline', TRY.format(tl.filter(t => t.kind === 'in').reduce((a, t) => a + t.try, 0))) : '<p class="note">No entries yet.</p>';
    $('allocation').innerHTML = row('Starting capital in TRY', TRY.format(x.funds)) + row('Purchases, costs and reserve', TRY.format(x.uses)) + row('Proposed opening deposit', TRY.format(x.proposed)) + (over > 0 ? row('⚠ Purchases exceed funds by', TRY.format(over)) : '') + row('Difference from baseline deposit', TRY.format(m('bDeposits') - x.proposed));
    $('expenseResult').innerHTML = row('Monthly total', TRY.format(x.monthly)) + row('Annual total', TRY.format(x.annual));
    $('depositResult').innerHTML = row('Selected deposit term', `${x.termDays} days`) + (ren ? row('Next renewal', ren.date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) + (ren.days >= 0 ? ` (in ${ren.days} days)` : ` (${-ren.days} days ago)`)) : '') + row('Estimated net interest at maturity', TRY.format(x.termInterest)) + row('Monthly planning equivalent', TRY.format(x.monthlyInterest)) + row('Interest left after inflation, per month', TRY.format(x.safeAnnualInterest / 12)) + row('Monthly cash income', TRY.format(x.cashIn)) + row('Monthly expenses', TRY.format(x.monthly)) + row(x.surplus >= 0 ? 'Unspent balance' : 'Shortfall', TRY.format(Math.abs(x.surplus))) + row('Rolled into deposit', TRY.format(x.roll)) + (x.drawdown > 0 ? row('Withdrawn from deposit to cover shortfall', TRY.format(x.drawdown)) : '') + row('Projected next deposit', TRY.format(Math.max(0, m('deposits') + x.roll - x.drawdown)));
    $('currencyResult').innerHTML = x.fx.map(y => row(`${y.name}/TRY vs baseline`, `${y.change>=0?'+':''}${y.change.toFixed(1)}% nominal · ${y.real>=0?'+':''}${y.real.toFixed(1)}% real`)).join('') + '<p class="note">The currency factor looks at how much the lira has lost against the dollar after removing cumulative inflation: 5% yellow, 10% orange, 20% red.</p>';
    $('position').innerHTML = row('Day-one baseline', TRY.format(x.bp + x.bi)) + row('Inflation-adjusted baseline', TRY.format((x.bp + x.bi) * cumFactor())) + row('Current net worth', TRY.format(x.total)) + row('Total PPI (incl. personal assets)', x.bp + x.bi > 0 ? x.totalPpi.toFixed(1) : 'Not established');
    $('cashflow').innerHTML = row('Monthly cash income', TRY.format(x.cashIn)) + incomeRows(x) + row('Monthly expenses', TRY.format(x.monthly)) + row(x.surplus >= 0 ? 'Unspent surplus' : 'Shortfall', TRY.format(Math.abs(x.surplus))) + (hasDep ? row('Safe monthly spending', TRY.format(x.safeCashIn)) + row(x.safeSurplus >= 0 ? 'Room below the safe level' : 'Above the safe level by', TRY.format(Math.abs(x.safeSurplus))) : '') + (x.wifeCounted > 0 ? row(x.surplus - x.wifeCounted >= 0 ? 'Surplus without Sevilay’s income' : 'Shortfall without Sevilay’s income', TRY.format(Math.abs(x.surplus - x.wifeCounted))) : '') + (ED.id === 'family' && !hasDep ? '' : row(x.drawdown > 0 ? 'Drawdown from term deposit' : 'Rollover to term deposit', TRY.format(x.drawdown > 0 ? x.drawdown : x.roll))) + (hasDep ? '<p class="note">Safe spending counts only the interest left after inflation, so the deposit keeps its buying power.</p>' : '');
    $('assetSummary').innerHTML = row('Apartment', TRY.format(m('apartment'))) + row('Investment property', TRY.format(m('investment'))) + row('Term deposit', TRY.format(m('deposits'))) + row('Cash reserve', TRY.format(m('currentCash'))) + row('Gold', (n('goldGrams') > 0 ? n('goldGrams') + ' g · ' : '') + TRY.format(x.goldValue)) + row('USD holdings', `US$${m('usdHoldings').toLocaleString('en-AU',{maximumFractionDigits:2})} · ${TRY.format(m('usdHoldings')*Math.max(n('usdTry'),0))}`) + row('USD ETFs', `US$${m('etfUsd').toLocaleString('en-AU',{maximumFractionDigits:0})} · ${TRY.format(x.etfTry)}`) + row('Total investable capital', TRY.format(x.invest)) + row('Total net worth', TRY.format(x.total));
    renderSuper(x);
    const complete = x.bi > 0, // the investable baseline is what PPI and status depend on; personal assets may legitimately be 0 for now
        pre = $('startDate').value && todayTR() < $('startDate').value;
    let base = 'GREY';
    if (complete && !pre) base = x.invPpi >= 100 ? 'GREEN' : x.invPpi >= 95 ? 'YELLOW' : x.invPpi >= 90 ? 'ORANGE' : 'RED';
    // v5.6 income & return: red only when the real return is below -2%; a slightly negative return (0 to -2%)
    // or spending above the safe level (eating into the deposit's buying power) is yellow; a cash shortfall is orange
    let dep = hasDep && x.real < -2 ? 'RED' : x.surplus < 0 ? 'ORANGE' : (hasDep && x.real < 0) || x.safeSurplus < 0 ? 'YELLOW' : 'GREEN',
        cur = x.usdReal < 5 ? 'GREEN' : x.usdReal < 10 ? 'YELLOW' : x.usdReal < 20 ? 'ORANGE' : 'RED'; // lira's real loss against the dollar since the baseline
    const arr = [base, dep, cur],
        reds = arr.filter(z => z === 'RED').length;
    let overall = pre || !complete ? 'GREY' : reds >= 2 ? 'RED' : reds === 1 || arr.includes('ORANGE') ? 'ORANGE' : arr.includes('YELLOW') ? 'YELLOW' : 'GREEN';
    const allAlerts = [
            [x.bi > 0 ? `Investable PPI ${x.invPpi.toFixed(1)}` : 'Investable PPI not established', x.bi <= 0 || x.invPpi >= 100],
            [`Real return ${x.real.toFixed(1)}%`, x.real >= 0],
            [`${x.surplus>=0?'Monthly surplus':'Monthly shortfall'} ${TRY.format(Math.abs(x.surplus))}`, x.surplus >= 0],
            [`${x.safeSurplus>=0?'Within safe spending by':'Above safe spending by'} ${TRY.format(Math.abs(x.safeSurplus))}`, x.safeSurplus >= 0],
            [x.weak ? 'Currency movement requires review' : 'Currency movement within range', !x.weak]
        ].filter(a => (hasDep || !/^(Real return|Within safe|Above safe)/.test(a[0])) && (ED.id !== 'family' || !/^(Investable PPI|Currency movement)/.test(a[0]))).concat(ren && ren.days <= 7 ? [[ren.days >= 0 ? `Deposit renews in ${ren.days} day${ren.days===1?'':'s'}: check the new rate` : 'Renewal date has passed: update the date the deposit was placed', false]] : []),
        mode = $('viewMode').value,
        detailed = mode === 'detailed',
        shownAlerts = detailed ? allAlerts : allAlerts.filter(a => !a[1]);
    document.body.dataset.mode = detailed || mode === 'budget' ? mode : 'simple';
    $('alerts').innerHTML = (shownAlerts.length ? shownAlerts : [['Nothing needs attention right now', true]]).map(([t, ok]) => `<div class="alert-line${ok?'':' warn'}"><b>${ok?'✓':'⚠'}</b><span>${t}</span></div>`).join('');
    $('cumSource').textContent = {
        index: 'Calculated from the CPI index ratio.',
        estimate: 'Estimated from annual CPI since the baseline date. Enter baseline and latest CPI index values (same series) for an exact figure.',
        manual: 'Manual value. Inflation is NOT being applied unless you enter it, or set a baseline date / CPI indices.'
    }[x.cumSource];
    $('overall').textContent = overall;
    $('overall').className = 'pill ' + overall.toLowerCase();
    $('why').textContent = pre ? 'Pre-retirement: colours start on ' + new Date($('startDate').value + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : !complete ? 'Create a baseline in Capital setup to start monitoring' : 'Plan status ' + overall.toLowerCase();
    $('statusDrivers').innerHTML = [['Purchasing power', base], ['Income & return', dep], ['Currency', cur]].map(([n, v]) => `<span class="pill ${v.toLowerCase()}">${n}: ${v}</span>`).join('') + (pre || !complete ? '<small class="note">Factors are shown for information; the overall colour stays grey until monitoring starts.</small>' : '');
    $('ppiKpi').textContent = x.bi > 0 ? x.invPpi.toFixed(1) : '—';
    $('realKpi').textContent = `${x.real>=0?'+':''}${x.real.toFixed(1)}%`;
    // v5.8: coverage uses the deposit interest left after inflation, plus the super pension and the safe ETF amount
    $('coverageKpi').textContent = x.annual ? `${((x.safeAnnualInterest + 12 * (x.pensionTry + x.etfMonthlyTry))/x.annual).toFixed(2)}×` : '—';
    $('investKpi').textContent = TRY.format(x.invest);
    // v5.7: compare with the opening amount grown by inflation (same basis as Investable PPI)
    const realGain = x.invest - x.bi * cumFactor();
    $('investChange').textContent = x.bi > 0 ? `${realGain>=0?'+':''}${TRY.format(realGain)} vs opening, after inflation` : 'No opening value yet';
    $('goldCalcResult').innerHTML = row('Equivalent troy ounces', x.goldOz.toFixed(4)) + row('Spot value in USD', `US$${x.goldSpotUsd.toLocaleString('en-AU',{maximumFractionDigits:2})}`) + row('Spot market value in TRY', TRY.format(x.goldSpotTry)) + row('Estimated purchase cost in TRY', TRY.format(x.goldTotalTry));
    $('usdSafetySummary').innerHTML = row('TRY deposit', TRY.format(m('deposits'))) + row('Deposit value in USD', `US$${x.depositUsd.toLocaleString('en-AU',{maximumFractionDigits:0})}`) + row('USD value change', `${x.depositUsdChange>=0?'+':''}${x.depositUsdChange.toFixed(1)}%`) + row('USD safety-net share', `${x.usdSafetyShare.toFixed(1)}%`);
    $('usdStressWarning').hidden = x.stressValid;
    $('usdSafetyDetail').innerHTML = row('Opening deposit value in USD', `US$${x.openingDepositUsd.toLocaleString('en-AU',{maximumFractionDigits:0})}`) + row('Current deposit value in USD', `US$${x.depositUsd.toLocaleString('en-AU',{maximumFractionDigits:0})}`) + row('Current change from opening USD value', `${x.depositUsdChange>=0?'+':''}${x.depositUsdChange.toFixed(1)}%`) + row('USD/TRY preservation break-even', x.usdBreakEvenRate > 0 ? x.usdBreakEvenRate.toFixed(2) : 'Not established') + row('Assumed stress USD/TRY rate', x.stressValid ? x.stressRate.toFixed(2) : '—') + row('Current value at stress rate', x.stressValid ? `US$${x.stressDepositUsd.toLocaleString('en-AU',{maximumFractionDigits:0})}` : '—') + row('Change at stress rate', x.stressValid && x.stressUsdChange !== null ? `${x.stressUsdChange>=0?'+':''}${x.stressUsdChange.toFixed(1)}%` : '—') + row('Projected maturity value at stress rate', x.stressValid ? `US$${x.stressMaturityUsd.toLocaleString('en-AU',{maximumFractionDigits:0})}` : '—') + row('Maturity change at stress rate', x.stressValid && x.stressMaturityChange !== null ? `${x.stressMaturityChange>=0?'+':''}${x.stressMaturityChange.toFixed(1)}%` : '—') + row('TRY deposit share', `${x.tryDepositShare.toFixed(1)}%`) + row('USD safety-net share', `${x.usdSafetyShare.toFixed(1)}%`) + row('Transfer to USD needed for target', TRY.format(x.usdSafetyGapTry));
    const checks = [
        ['Stress rate', x.stressValid],
        ['USD current rate', n('usdTry') > 0],
        ['USD baseline rate', n('usdBase') > 0],
        ['Opening deposit baseline', m('bDeposits') > 0],
        ['Deposit rate', n('depositRate') >= 0 && n('depositRate') <= 100],
        ['Inflation', n('inflation') >= -10 && n('inflation') <= 200],
        ['Inflation tracking', x.cumSource !== 'manual' || n('cumInflation') > 0, 'Set a Baseline date (or both CPI indices), or enter cumulative inflation, under Setup → Rates & inflation'],
        ['Withholding (stopaj) entered', n('withholding') > 0 && n('withholding') < 100, 'Enter your bank\'s withholding % under Money → Income & deposit'],
        ['Super pension amount', !['pension', 'both'].includes(x.superChoice) || m('superPension') > 0, 'Enter the pension from CSC’s i-Estimator under Money → Super & ETFs'],
        ['Purchases within funds', x.uses <= x.funds, 'Reduce purchases or increase funds in Setup → Capital & purchases']
    ];
    const badChecks = checks.filter(c => !c[1]).length;
    $('detailsSummary').textContent = 'More detail' + (badChecks ? ` · ${badChecks} check${badChecks>1?'s':''} need${badChecks>1?'':'s'} attention` : '');
    $('calculationChecks').innerHTML = checks.map(([a, ok, hint]) => row(a, `<span class="${ok?'check-ok':'check-warn'}">${ok?'Valid':hint||'Check input'}</span>`)).join('');
    project(x);
    $('realKpi').classList.toggle('neg', x.real < 0);
    // the PPI figure uses the same colour as its alert and the status key: 100+ green, 95-100 yellow, 90-95 orange, under 90 red
    const ppiClass = x.bi <= 0 ? 'c-grey' : x.invPpi >= 100 ? '' : x.invPpi >= 95 ? 'c-yellow' : x.invPpi >= 90 ? 'c-orange' : 'c-red';
    ['c-grey', 'c-yellow', 'c-orange', 'c-red'].forEach(c => $('ppiKpi').classList.toggle(c, c === ppiClass));
    if ($('bkIncome')) budgetCards(x);
    locInputs();
    save();
    return x
}


// ---------- Scenario projection ----------
let pjLast = null;
function pjRun(x, withWife) {
    const N = +$('pjMonths').value || 24,
        infl = ($('pjInfl').value === '' ? inflPct('inflation') : inflPct('pjInfl')) / 100,
        dep = n('pjDep') / 100,
        w = Math.min(100, Math.max(0, n('withholding'))) / 100,
        k = Math.max(0, Math.round(n('pjRate1Months'))),
        move = Math.max(1, Math.round(n('pjMove')) || 1),
        wifeFrom = Math.max(1, Math.round(n('pjWifeFrom')) || 1),
        fxNow = Math.max(n('audTry'), 0),
        usdNow = Math.max(n('usdTry'), 0),
        propM = Math.round(n('pjPropMonth')),
        propCost = m('pjPropCost'),
        rent = m('pjRent'),
        // v5.6: other income starts in the month you move and rises with inflation;
        // rent from a property you already own counts from month 1 (a planned purchase uses the projection's own rent)
        other = m('otherIncome'),
        rentNow = m('investment') > 0 ? m('rentalIncome') : 0,
        // v5.8 super and ETFs. Month 1 is this month; super payments start in the month of the start date
        today = todayTR(),
        ss = $('superStart').value,
        superFrom = ss ? Math.max(1, (+ss.slice(0, 4) - +today.slice(0, 4)) * 12 + (+ss.slice(5, 7) - +today.slice(5, 7)) + 1) : 1,
        ausCpi = n('superCpi') / 100,
        lumpPending = x.superLumpAud > 0 && !!ss && today < ss, // once the start date has passed, the lump sum is assumed to be recorded already
        lumpTo = $('superLumpTo').value,
        etfUsdMonth = x.etfMonthlyTry / Math.max(n('usdTry'), .0001),
        tr = {};
    $('pjTransfers').value.split(',').forEach(p => {
        const [mo, amt] = p.split(':'),
            t = Math.round(pm(mo)),
            a = pm(amt);
        if (t >= 1 && t <= N && a > 0) tr[t] = (tr[t] || 0) + a * fxNow * Math.pow(1 + dep, t / 12)
    });
    let B = m('deposits'),
        paidReal = B,
        depleted = null,
        bought = false,
        short = 0;
    const rows = [];
    for (let t = 1; t <= N; t++) {
        const D = Math.pow(1 + infl, t / 12),
            grow = Math.pow(1 + infl, (t - 1) / 12),
            idx = $('pjWifeIdx').checked ? grow : 1;
        if (tr[t]) {
            B += tr[t];
            paidReal += tr[t] / grow
        }
        if (propM === t && propCost > 0) {
            const c = propCost * grow;
            if (B >= c) {
                B -= c;
                bought = true
            } else short = c - B
        }
        B += B * ((t <= k ? n('pjRate1') : n('pjRate2')) / 100 * (1 - w)) / 12;
        if (t >= move) B -= (x.monthly - other) * grow;
        if (rentNow > 0) B += rentNow * grow;
        if (withWife && t >= wifeFrom) B += x.wifeCounted * idx;
        if (bought && t > propM) B += rent * grow;
        const fxG = Math.pow(1 + dep, t / 12); // AUD/TRY and USD/TRY rise by the assumed lira depreciation
        if (x.pensionAudNet > 0 && t >= superFrom) B += x.pensionAudNet * Math.pow(1 + ausCpi, (t - superFrom) / 12) * fxNow * fxG;
        if (lumpPending && lumpTo === 'deposit' && t === superFrom) {
            const c = x.superLumpAud * fxNow * fxG;
            B += c;
            paidReal += c / grow
        }
        if (lumpPending && lumpTo !== 'deposit' && t >= superFrom) B += x.superLumpAud * fxNow * fxG * x.lumpRate / 12;
        if (etfUsdMonth > 0) B += etfUsdMonth * usdNow * fxG;
        if (B < 0) {
            B = 0;
            if (depleted === null) depleted = t
        }
        rows.push({ t, B, real: B / D, usd: usdNow > 0 ? B / (usdNow * Math.pow(1 + dep, t / 12)) : 0 })
    }
    const end = rows[N - 1],
        propReal = bought ? propCost : 0; // property price is assumed to keep its real value
    return { rows, depleted, end, change: paidReal > 0 ? ((end.real + propReal) / paidReal - 1) * 100 : 0, N, infl, w, bought, short, propReal, propM, rent }
}

function project(x) {
    const a = pjRun(x, true),
        b = pjRun(x, false),
        col = r => [row('Deposit at the end', TRY.format(r.end.B)), row('Deposit in today\'s lira', TRY.format(r.end.real)), row('Deposit in US dollars (at the assumed depreciation)', 'US$' + Math.round(r.end.usd).toLocaleString('en-AU'))].concat(r.bought ? [row('Investment property (today\'s lira)', TRY.format(r.propReal)), row('Gross rental yield', (r.rent * 12 / r.propReal * 100).toFixed(1) + '%')] : []).concat([row('Real change vs money paid in, after spending', `${r.change>=0?'+':''}${r.change.toFixed(1)}%`), row('Runway', r.depleted ? `Runs out in month ${r.depleted}` : `Lasts all ${r.N} months`)]).join('');
    pjLast = { a, b };
    let tbl = '<table class="pj-table"><tr><th>Month</th><th>With Sevilay’s income</th><th>Without</th></tr>';
    for (let t = 3; t <= a.N; t += 3) tbl += `<tr><td>${t}</td><td>${TRY.format(a.rows[t-1].real)}</td><td>${TRY.format(b.rows[t-1].real)}</td></tr>`;
    const hi = Math.max(1, ...a.rows.concat(b.rows).map(r => Math.max(r.real, r.B))),
        X = i => 10 + i / Math.max(1, a.N - 1) * 280,
        Y = v => 110 - v / hi * 100,
        line = (r, key, c, dash) => `<polyline fill="none" stroke="${c}" stroke-width="${dash ? 1.2 : 2}"${dash ? ' stroke-dasharray="3 2" opacity=".8"' : ''} points="${r.rows.map((q, i) => X(i).toFixed(1) + ',' + Y(q[key]).toFixed(1)).join(' ')}"/>`;
    $('pjOut').innerHTML = `<h3>With Sevilay’s income</h3>${col(a)}<h3>Without Sevilay’s income</h3>${col(b)}<p class="note">Gross rate needed just to keep pace with ${(a.infl*100).toFixed(1)}% inflation after stopaj: about ${(a.infl*100/(1-a.w)).toFixed(1)}%. Planned transfers are in AUD and convert at today\u2019s AUD/TRY, weakening by the assumed depreciation (assuming AUD/USD stays unchanged). Expenses, other income, rent and property prices rise with inflation. Other income counts from the month you move; rent from a property you already own counts from month 1. Cash, gold and dollar holdings are not included.</p><p class="note">Super and ETFs: the pension counts from the month of its start date, rising with Australian CPI and converted at an AUD/TRY that weakens by the assumed depreciation. A lump sum not yet received goes into the deposit, or adds its safe monthly amount if it goes to ETFs or AUD. ETF holdings add their safe monthly amount. Choose an option under Money → Super &amp; ETFs.</p>${a.short > 0 ? `<p class="note">\u26a0 The deposit does not hold enough in month ${a.propM} for the property (short by ${TRY.format(a.short)}), so it is not bought in this projection.</p>` : ''}` + tbl + '</table><p class="note">Deposit in today\'s lira.</p>';
    $('pjChart').innerHTML = `<svg viewBox="0 0 300 130" role="img" aria-label="Deposit in today's lira (solid) and as a plain lira amount (dashed), with and without Sevilay’s income"><line x1="10" y1="110" x2="290" y2="110" stroke="#9aa8b8" stroke-width=".5"/>${line(b,'B','#c93434',1)}${line(a,'B','#178255',1)}${line(b,'real','#c93434')}${line(a,'real','#178255')}<text x="10" y="9" font-size="8" fill="currentColor">${TRY.format(hi)}</text><text x="10" y="126" font-size="8" fill="currentColor">Month 1</text><text x="290" y="126" font-size="8" text-anchor="end" fill="currentColor">Month ${a.N}</text></svg><div class="pj-legend"><span class="pill green">With Sevilay’s income</span><span class="pill red">Without</span></div><p class="note">Solid lines: what the deposit buys, in today’s lira. Dashed lines: the plain lira amount. A falling solid line means interest after stopaj is below inflation, even while the lira amount grows.</p>`
}

const GROUPS = ED.groups || [
    { id: 'dashboard', views: ['dashboard'], names: { dashboard: 'Dashboard' } },
    { id: 'setup', views: ['capital', 'economy'], names: { capital: 'Capital & purchases', economy: 'Rates & inflation' } },
    { id: 'money', views: ['assets', 'expenses', 'deposit', 'super'], names: { assets: 'Assets', expenses: 'Expenses', deposit: 'Income & deposit', super: 'Super & ETFs' } },
    { id: 'plan', views: ['projection'], names: { projection: 'Plan' } },
    { id: 'settings', views: ['settings'], names: { settings: 'Settings' } }
];

function show(id) {
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === id));
    const g = GROUPS.find(g => g.views.includes(id)) || GROUPS[0];
    document.querySelectorAll('[data-group]').forEach(b => b.classList.toggle('active', b.dataset.group === g.id));
    $('subnav').hidden = g.views.length < 2;
    $('subnav').innerHTML = g.views.map(v => `<button data-view="${v}" class="${v===id?'active':''}">${esc(g.names[v] || v)}</button>`).join('');
    $('subnav').querySelectorAll('button').forEach(b => b.onclick = () => show(b.dataset.view));
    scrollTo(0, 0)
}
document.querySelectorAll('[data-group]').forEach(b => b.onclick = () => show(GROUPS.find(g => g.id === b.dataset.group).views[0]));

// ---------- Language: English / Türkçe ----------
// Wording lives in lang-tr.js. The app is written in English; in another language each piece of text is looked up
// (exact phrase first, then phrases with {1}, {2} placeholders) and anything missing simply stays in English.
let LANG = 'en',
    TX = { exact: {}, rules: [] };
const TITLE_EN = document.title,
    MONTHS_TR = { Jan: 'Oca', Feb: 'Şub', Mar: 'Mar', Apr: 'Nis', May: 'May', Jun: 'Haz', Jul: 'Tem', Aug: 'Ağu', Sep: 'Eyl', Oct: 'Eki', Nov: 'Kas', Dec: 'Ara' },
    NUMBER = /(?<![\w.,])\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\d)|(?<![\w.,])\d+\.\d+(?![\d.])/g;

function buildTx() {
    TX = { exact: {}, rules: [] };
    for (const [k, v] of Object.entries((window.I18N || {})[LANG] || {})) {
        if (/\{\d\}/.test(k)) TX.rules.push([new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.*?)') + '$', 's'), v]);
        else TX.exact[k] = v
    }
}

function tt(s) {
    if (LANG === 'en') return s;
    const k = s.trim();
    if (!k) return s;
    let out = TX.exact[k];
    if (out === undefined)
        for (const [re, tpl] of TX.rules) {
            const m = k.match(re);
            if (m) {
                out = tpl.replace(/\{(\d)\}/g, (_, i) => tt(m[+i] || ''));
                break
            }
        }
    return out === undefined ? s : s.replace(k, () => out)
}

// English number and date style -> the active language's style (Turkish: 1.300.000 and 36,5; 1 Oca 2027)
function loc(s) {
    if (LANG !== 'tr') return s;
    return s.replace(NUMBER, t => t.replace(/[.,]/g, c => c === ',' ? '.' : ','))
        .replace(/(\d{1,2} )(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)( \d{4})/g, (_, a, m, b) => a + MONTHS_TR[m] + b)
        .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, '$1.$2.$3')
        .replace(/(\d:\d{2}(?::\d{2})?) (am|pm)\b/g, (_, t, p) => t + ' ' + (p === 'am' ? 'ÖÖ' : 'ÖS'))
}
const shown = s => loc(tt(s));

function applyNode(n) {
    if (n.__tr !== undefined && n.nodeValue !== n.__tr) n.__en = undefined; // the app wrote new English text here
    if (n.__en === undefined) n.__en = n.nodeValue;
    const out = LANG === 'en' ? n.__en : shown(n.__en);
    n.__tr = out;
    if (n.nodeValue !== out) n.nodeValue = out
}

function applyAttrs(el) {
    for (const a of ['placeholder', 'aria-label', 'title']) {
        if (!el.hasAttribute(a)) continue;
        const st = el.__a = el.__a || {};
        if (st[a] === undefined || el.getAttribute(a) !== st[a + '_tr']) st[a] = el.getAttribute(a);
        const out = LANG === 'en' ? st[a] : shown(st[a]);
        st[a + '_tr'] = out;
        if (el.getAttribute(a) !== out) el.setAttribute(a, out)
    }
}

function applyHtml(el) { // short sentences that contain <b>...</b> are translated as a whole
    if (el.__enHtml === undefined) {
        el.__enHtml = el.innerHTML.trim();
        el.setAttribute('data-i18n-html', '1')
    }
    const out = LANG === 'en' ? el.__enHtml : shown(el.__enHtml);
    if (el.innerHTML !== out) el.innerHTML = out
}

function applyTree(root) {
    if (root.nodeType === 3) {
        if (root.nodeValue.trim() && !root.parentElement?.closest('script,style,textarea,[data-i18n-html]')) applyNode(root);
        return
    }
    if (root.nodeType !== 1 || root.closest?.('script,style,[data-i18n-html]')) return;
    // a sentence with bold words in the middle (<b>) is translated as a whole; rows and cards (<strong>) are not
    root.querySelectorAll('b').forEach(b => {
        const p = b.parentElement;
        if (p && !p.closest('[data-i18n-html]') && [...p.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) applyHtml(p)
    });
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
        nodes = [];
    for (let n = w.nextNode(); n; n = w.nextNode())
        if (n.nodeValue.trim() && !n.parentElement.closest('script,style,textarea,[data-i18n-html]')) nodes.push(n);
    nodes.forEach(applyNode);
    [root, ...root.querySelectorAll('[placeholder],[aria-label],[title]')].forEach(applyAttrs)
}

const i18nObserver = new MutationObserver(muts => {
    if (LANG === 'en') return;
    for (const m of muts) {
        if (m.type === 'characterData') {
            if (m.target.nodeValue !== m.target.__tr && !m.target.parentElement?.closest('[data-i18n-html]')) applyNode(m.target)
        } else m.addedNodes.forEach(applyTree)
    }
});
i18nObserver.observe(document.body, { childList: true, subtree: true, characterData: true });

function flushI18n() { // translate anything pending right now (used before printing)
    const pending = i18nObserver.takeRecords();
    if (LANG !== 'en')
        for (const m of pending)
            if (m.type === 'characterData') applyNode(m.target);
            else m.addedNodes.forEach(applyTree)
}

function setLang(l) {
    LANG = l === 'tr' ? 'tr' : 'en';
    buildTx();
    document.documentElement.lang = LANG;
    document.title = LANG === 'en' ? TITLE_EN : shown(TITLE_EN);
    i18nObserver.takeRecords();
    applyTree(document.body);
    locInputs()
}
const nativeAlert = window.alert.bind(window),
    nativeConfirm = window.confirm.bind(window);
window.alert = m => nativeAlert(shown(String(m)));
window.confirm = m => nativeConfirm(shown(String(m)));
$('lang').addEventListener('change', () => {
    setLang($('lang').value);
    calc()
});
try { // first visit: follow the browser's language
    const saved = JSON.parse(localStorage.getItem('rcc-v40') || 'null');
    if (!saved || !saved.lang) $('lang').value = ED.defaultLang || (/^tr\b/i.test(navigator.language || '') ? 'tr' : 'en')
} catch (e) {}

// ---------- v5.6 page updates ----------
// Updated wording and the version number, applied here in case an older index.html is still in use.
// If a sentence is not found (for example after index.html is edited), nothing happens and the page text is kept.
const RELABEL = [
    ['All clear: Investable PPI is 100 or more (purchasing power held), real return is not negative with no monthly shortfall, and no currency is flagged.',
        'All clear: Investable PPI is 100 or more (purchasing power held), real return is not negative, spending is within the safe level, and no currency is flagged.'],
    ['Watch: Investable PPI is 95 to 100, or the dollar is up 5 to 10% against the lira after inflation.',
        'Watch: Investable PPI is 95 to 100, real return is slightly negative (0 to −2%), spending is above the safe level (it eats into the deposit’s buying power), or the dollar is up 5 to 10% against the lira after inflation.'],
    ['Urgent: two or more factors are red. A factor is red when PPI is below 90, real return is negative, or the dollar is up 20% or more after inflation.',
        'Urgent: two or more factors are red. A factor is red when PPI is below 90, real return is below −2%, or the dollar is up 20% or more after inflation.'],
    ["Annual interest against today's annual expenses, before inflation",
        "Safe income from savings, pension and ETFs, against today's annual expenses"]
];
(function relabel() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let nd = w.nextNode(); nd; nd = w.nextNode()) {
        const k = nd.nodeValue.trim();
        for (const [a, b] of RELABEL)
            if (k === a) { nd.nodeValue = nd.nodeValue.replace(a, b); break }
        if (/\bv5\.[5-8]\b/.test(nd.nodeValue)) nd.nodeValue = nd.nodeValue.replace(/\bv5\.[5-8]\b/, 'v' + APP_VERSION)
    }
})();
// Buying dollars from the deposit: moves the money so it is not counted twice (in the deposit AND in USD holdings)
(function addUsdBuy() {
    const host = $('usdSafetyDetail');
    if (!host) return;
    host.insertAdjacentHTML('afterend', '<div class="usd-buy"><h3>Buy US dollars from the deposit</h3><p class="note">Moves the money out of the term deposit and into your USD holdings, so it is not counted twice.</p><label>US dollars bought<input id="buyUsdAmt" type="text" inputmode="decimal" value="0"></label><label>USD/TRY rate you got (blank = current rate)<input id="buyUsdRate" type="text" inputmode="decimal" value=""></label><button type="button" id="buyUsd">Record dollar purchase</button></div>')
})();

load();
setLang($('lang').value);
document.querySelectorAll('.money').forEach(e => {
    fmt(e);
    e.onfocus = () => e.value = pm(e.value) || '';
    e.onblur = () => {
        fmt(e);
        calc()
    }
});
inputs.forEach(e => e.addEventListener('input', calc));
inputs.forEach(e => e.addEventListener('change', calc));
$('depositTerm').onchange = () => {
    $('customTermLabel').hidden = $('depositTerm').value !== 'custom';
    calc()
};
$('customTermLabel').hidden = $('depositTerm').value !== 'custom';
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => show(b.dataset.view));
$('menu').onclick = () => show('settings');
$('baselineLocked').onchange = () => {
    lock();
    calc()
};
function topups() {
    try {
        const a = JSON.parse($('topupLog').value || '[]');
        return Array.isArray(a) ? a.filter(t => t && typeof t === 'object' && isFinite(+t.try) && +t.try !== 0).slice(0, 200).map(t => ({ kind: t.kind === 'out' || t.kind === 'add' ? t.kind : 'in', what: String(t.what || '').slice(0, 20), date: String(t.date || '').slice(0, 10), aud: +t.aud || 0, rate: +t.rate || 0, fees: +t.fees || 0, try: +t.try, f: +t.f > 0 ? +t.f : 1, usd: +t.usd || 0, g: +t.g || 0, u: +t.u || 0 })) : []
    } catch (e) { return [] }
}
const ASSET_FIELDS = { apartment: ['apartment', 'bApartment'], vehicle: ['vehicle', 'bVehicle'], furnishings: ['furnishings', 'bFurnishings'], investment: ['investment', 'bInvestment'] };
$('addTopup').onclick = () => {
    if (!(m('bDeposits') > 0)) return alert('Create the baseline first with your first transfer, under Capital setup.');
    const aud = m('topupAud'),
        rate = n('topupRate') > 0 ? n('topupRate') : n('audTry'),
        net = aud * rate - m('topupFees'),
        f = cumFactor();
    if (!(aud > 0 && rate > 0)) return alert('Enter the AUD amount received and the AUD/TRY rate you got.');
    if (!(net > 0)) return alert('The fees exceed the amount received.');
    if (!confirm(`Add ${AUD.format(aud)} at ${rate} = ${TRY.format(net)} to your deposit and baseline?`)) return;
    const log = topups();
    log.push({ kind: 'in', date: $('topupDate').value || todayTR(), aud, rate, fees: m('topupFees'), try: net, f, usd: n('usdTry') });
    $('topupLog').value = JSON.stringify(log);
    $('deposits').value = TRY.format(m('deposits') + net);
    $('bDeposits').value = TRY.format(m('bDeposits') + net / f);
    $('topupAud').value = '0';
    $('topupFees').value = '0';
    calc()
};
// A purchase moves money from the deposit into an asset. Both sides move by the same real amount,
// so total PPI is unchanged and investable PPI is not read as a loss.
$('addOut').onclick = () => {
    if (!(m('bDeposits') > 0)) return alert('Create the baseline first, under Capital setup.');
    const amt = m('outAmount'),
        what = $('outWhat').value,
        map = ASSET_FIELDS[what],
        f = cumFactor();
    if (!(amt > 0) || !map) return alert('Enter the amount paid.');
    if (amt > m('deposits')) return alert('That is more than your term deposit holds. Check the amount, or update the deposit balance first.');
    if (!confirm(`Move ${TRY.format(amt)} from your deposit into the ${what}?`)) return;
    const log = topups();
    log.push({ kind: 'out', what, date: $('outDate').value || todayTR(), try: -amt, f, usd: n('usdTry') });
    $('topupLog').value = JSON.stringify(log);
    $('deposits').value = TRY.format(m('deposits') - amt);
    $('bDeposits').value = TRY.format(Math.max(0, m('bDeposits') - amt / f));
    $(map[0]).value = TRY.format(m(map[0]) + amt);
    $(map[1]).value = TRY.format(m(map[1]) + amt / f);
    $('outAmount').value = '0';
    calc()
};
$('undoTopup').onclick = () => {
    const log = topups(),
        t = log.pop();
    if (!t) return alert('There are no entries to undo.');
    if (!confirm(`Remove the last entry (${TRY.format(Math.abs(t.try))}) from your deposit and baseline?`)) return;
    if (t.kind !== 'add') { // v5.8: new money put straight into ETFs never touched the deposit
        $('deposits').value = TRY.format(Math.max(0, m('deposits') - t.try));
        $('bDeposits').value = TRY.format(Math.max(0, m('bDeposits') - t.try / t.f))
    }
    const map = t.kind === 'out' && ASSET_FIELDS[t.what];
    if (map) {
        $(map[0]).value = TRY.format(Math.max(0, m(map[0]) + t.try));
        $(map[1]).value = TRY.format(Math.max(0, m(map[1]) + t.try / t.f))
    }
    if (t.kind === 'out' && t.what === 'gold') {
        $('goldGrams').value = Math.max(0, n('goldGrams') - t.g).toFixed(2);
        $('bGold').value = TRY.format(Math.max(0, m('bGold') + t.try / t.f))
    }
    if (t.kind === 'out' && t.what === 'usd') {
        $('usdHoldings').value = Math.max(0, m('usdHoldings') - t.u).toFixed(2);
        $('bUsd').value = Math.max(0, m('bUsd') + t.try / t.f / Math.max(n('usdBase'), .0001)).toFixed(2)
    }
    if (t.what === 'etf') {
        $('etfUsd').value = Math.max(0, m('etfUsd') - t.u).toFixed(2);
        $('bEtf').value = Math.max(0, m('bEtf') - Math.abs(t.try) / t.f / Math.max(n('usdBase'), .0001)).toFixed(2)
    }
    $('topupLog').value = JSON.stringify(log);
    calc()
};
$('applySetup').onclick = () => {
    const x = model();
    if (x.uses > x.funds) return alert('Purchases and reserve exceed the funds allocated. Reduce them or increase funds before creating a baseline.');
    if ((m('bDeposits') > 0 || m('bApartment') > 0 || $('baselineLocked').checked) && !confirm('A baseline already exists. This replaces the baseline AND resets your current apartment, vehicle, furnishings, deposit and cash to the opening values. Continue?')) return;
    $('baselineLocked').checked = false;
    lock();
    for (const [a, b, v] of [
            ['apartment', 'bApartment', m('purchaseApartment')],
            ['vehicle', 'bVehicle', m('purchaseVehicle')],
            ['furnishings', 'bFurnishings', m('purchaseFurnishings')],
            ['deposits', 'bDeposits', x.proposed],
            ['investment', 'bInvestment', m('purchaseInvestment')],
            ['currentCash', 'bCash', m('cashReserve')]
        ]) {
        $(a).value = TRY.format(v);
        $(b).value = TRY.format(v)
    }
    // Snapshot the market context at day one so later changes are measured from here
    $('usdBase').value = $('usdTry').value;
    if (n('latestCpi') > 0) $('baseCpi').value = $('latestCpi').value;
    $('baselineDate').value = todayTR();
    $('bEtf').value = m('etfUsd').toFixed(2); // v5.8: ETFs already held on day one are part of the baseline
    $('topupLog').value = '[]';
    if (!$('depositStart').value) $('depositStart').value = todayTR();
    $('baselineLocked').checked = true;
    lock();
    calc();
    show('dashboard')
};
$('setCpiBase').onclick = () => {
    if (n('latestCpi') > 0) {
        $('baseCpi').value = $('latestCpi').value;
        $('cumInflation').value = 0;
        calc()
    } else alert('No latest CPI index available.')
};

function resetAll() {
    if (confirm('Reset all saved values?')) {
        persistIds.forEach(id => $(id).type === 'checkbox' ? $(id).checked = def[id] : $(id).value = def[id]);
        localStorage.removeItem('rcc-v40');
        try { localStorage.removeItem('rcc-qs') } catch (e) {}
        document.querySelectorAll('.money').forEach(fmt);
        lock();
        calc()
    }
}
$('resetSettings').onclick = resetAll;
// v5.8: clear buttons. "Reset" restores the sample figures; these give a blank start.
(function addClearButtons() {
    const host = $('expenseResult');
    if (host && !$('clearExpenses')) host.insertAdjacentHTML('afterend', '<button id="clearExpenses" class="secondary" type="button">Clear all expenses</button>');
    const r = $('resetSettings');
    if (r && !$('clearAll')) {
        r.textContent = 'Reset to sample figures';
        r.className = 'secondary';
        r.insertAdjacentHTML('afterend', ' <button id="clearAll" class="danger" type="button">Clear all my figures (start blank)</button>');
    }
})();
$('clearExpenses').onclick = () => {
    if (!confirm('Set every expense, including the yearly insurance amounts, to 0?')) return;
    document.querySelectorAll('#expenses .expense').forEach(e => e.value = '0');
    document.querySelectorAll('#expenses .money').forEach(fmt);
    calc()
};
$('clearAll').onclick = () => {
    if (confirm('Download a backup before clearing? (Recommended)')) $('exportData').onclick();
    if (!confirm('Clear ALL your figures: assets, baseline, expenses, income, super, ETFs, the entries list and projection inputs? Rates, deposit settings, language and sync settings are kept. This cannot be undone without a backup.')) return;
    $('baselineLocked').checked = false;
    lock();
    document.querySelectorAll('input.money').forEach(e => e.value = '0');
    ['goldGrams', 'goldQuantity', 'bEtf', 'etfBuyUsd', 'buyUsdAmt', 'topupRate', 'cumInflation', 'baseCpi', 'pjPropMonth'].forEach(id => { if ($(id)) $(id).value = '0' });
    ['baselineDate', 'depositStart', 'topupDate', 'outDate', 'superStart', 'pjTransfers', 'buyUsdRate', 'etfBuyRate'].forEach(id => { if ($(id)) $(id).value = '' });
    $('topupLog').value = '[]';
    try { localStorage.removeItem('rcc-qs') } catch (e) {}
    document.querySelectorAll('.money').forEach(fmt);
    calc();
    show('dashboard')
};

function reportRow(a, b) {
    return `<div class="report-row"><span>${a}</span><strong>${b}</strong></div>`
}

function printReport() {
    const x = calc();
    $('reportDate').textContent = new Date().toLocaleString('en-AU', {
        dateStyle: 'long',
        timeStyle: 'short'
    });
    $('reportStatus').textContent = `Overall status: ${$('overall').textContent}`;
    $('reportSummary').innerHTML = reportRow('Overall status', $('overall').textContent) + reportRow('Total net worth', TRY.format(x.total)) + reportRow('Investable capital', TRY.format(x.invest)) + reportRow('Total PPI', x.bp + x.bi > 0 ? x.totalPpi.toFixed(1) : 'Not established') + reportRow('Investable PPI', x.bi > 0 ? x.invPpi.toFixed(1) : 'Not established');
    $('reportCapital').innerHTML = reportRow('Apartment', TRY.format(m('apartment'))) + reportRow('Vehicle', TRY.format(m('vehicle'))) + reportRow('Furnishings', TRY.format(m('furnishings'))) + reportRow('Investment property', TRY.format(m('investment'))) + reportRow('Term deposit', TRY.format(m('deposits'))) + reportRow('Cash reserve', TRY.format(m('currentCash'))) + reportRow('Gold holdings', TRY.format(x.goldValue)) + reportRow('USD holdings', `US$${m('usdHoldings').toLocaleString('en-AU',{maximumFractionDigits:2})} / ${TRY.format(m('usdHoldings')*Math.max(n('usdTry'),0))}`) + reportRow('USD ETFs', `US$${m('etfUsd').toLocaleString('en-AU',{maximumFractionDigits:0})} / ${TRY.format(x.etfTry)}`);
    $('reportCash').innerHTML = reportRow('Monthly cash income', TRY.format(x.cashIn)) + incomeRows(x, reportRow) + reportRow('MilitarySuper option', SUPER_NAMES[x.superChoice] || '—') + reportRow('Monthly expenses', TRY.format(x.monthly)) + reportRow(x.surplus >= 0 ? 'Monthly surplus' : 'Monthly shortfall', TRY.format(Math.abs(x.surplus))) + (m('deposits') > 0 ? reportRow('Safe monthly spending', TRY.format(x.safeCashIn)) + reportRow(x.safeSurplus >= 0 ? 'Room below the safe level' : 'Above the safe level by', TRY.format(Math.abs(x.safeSurplus))) : '') + reportRow('Planned deposit rollover', TRY.format(x.roll));
    $('reportDeposit').innerHTML = reportRow('Institution', esc($('bankName').value || 'Not specified')) + reportRow('Current deposit', TRY.format(m('deposits'))) + reportRow('Net annual rate', `${x.netRate.toFixed(2)}%`) + reportRow('Deposit term', `${x.termDays} days`) + reportRow('Day-count basis', `${x.dayBasis} days`) + reportRow('Net interest at maturity', TRY.format(x.termInterest)) + reportRow('Annualised net interest', TRY.format(x.annualInterest)) + reportRow('Interest left after inflation, per year', TRY.format(x.safeAnnualInterest)) + reportRow('Exact real return', `${x.real.toFixed(2)}%`);
    $('reportUsdSafety').innerHTML = reportRow('TRY deposit', TRY.format(m('deposits'))) + reportRow('Opening deposit in USD', x.openingDepositUsd > 0 ? `US$${x.openingDepositUsd.toLocaleString('en-AU',{maximumFractionDigits:0})}` : 'Not established') + reportRow('Current deposit in USD', `US$${x.depositUsd.toLocaleString('en-AU',{maximumFractionDigits:0})}`) + reportRow('USD value change', x.openingDepositUsd > 0 ? `${x.depositUsdChange>=0?'+':''}${x.depositUsdChange.toFixed(1)}%` : 'Not established') + reportRow('USD/TRY break-even', x.usdBreakEvenRate > 0 ? x.usdBreakEvenRate.toFixed(2) : 'Not established') + reportRow('Stress USD/TRY', x.stressValid ? x.stressRate.toFixed(2) : '—') + reportRow('USD safety-net share', `${x.usdSafetyShare.toFixed(1)}%`);
    $('reportEconomy').innerHTML = reportRow('Annual CPI', `${n('inflation').toFixed(2)}%`) + reportRow('Cumulative inflation', `${n('cumInflation').toFixed(2)}%`) + reportRow('USD/TRY', n('usdTry').toFixed(4)) + reportRow('AUD/TRY', n('audTry').toFixed(4));
    flushI18n();
    window.print()
}
$('printReport').onclick = printReport;
// v5.6: gold bought with deposit money is taken out of the deposit, so it is not counted twice
$('applyGold').onclick = () => {
    const x = model();
    if (x.goldOz <= 0) return alert('Enter a quantity to add.');
    const g = x.goldOz * 31.1034768,
        cost = x.goldTotalTry,
        f = cumFactor();
    if (!(cost > 0)) return alert('Enter the gold price and today\'s USD/TRY first.');
    if (cost > m('deposits')) return alert('That is more than your term deposit holds. Check the amount, or update the deposit balance first.');
    if (!confirm(`Buy ${g.toFixed(2)} g of gold for about ${TRY.format(cost)}, paid from your term deposit? (You hold ${n('goldGrams').toFixed(2)} g now.)`)) return;
    $('deposits').value = TRY.format(m('deposits') - cost);
    $('goldGrams').value = (n('goldGrams') + g).toFixed(2);
    if (m('bDeposits') > 0) { // with a baseline: record it so it can be undone, and move the baseline the same way
        const log = topups();
        log.push({ kind: 'out', what: 'gold', date: todayTR(), try: -cost, f, usd: n('usdTry'), g: +g.toFixed(2) });
        $('topupLog').value = JSON.stringify(log);
        $('bDeposits').value = TRY.format(Math.max(0, m('bDeposits') - cost / f));
        $('bGold').value = TRY.format(m('bGold') + cost / f)
    }
    $('goldQuantity').value = '0';
    calc()
};
$('buyUsd').onclick = () => {
    const usd = pm($('buyUsdAmt').value),
        rate = pm($('buyUsdRate').value) > 0 ? pm($('buyUsdRate').value) : n('usdTry'),
        cost = usd * rate,
        f = cumFactor();
    if (!(usd > 0 && rate > 0)) return alert('Enter the dollars bought and the USD/TRY rate.');
    if (cost > m('deposits')) return alert('That is more than your term deposit holds. Check the amount, or update the deposit balance first.');
    if (!confirm(`Buy US$${usd.toLocaleString('en-AU',{maximumFractionDigits:2})} at ${rate} = ${TRY.format(cost)}, paid from your term deposit?`)) return;
    $('deposits').value = TRY.format(m('deposits') - cost);
    $('usdHoldings').value = (m('usdHoldings') + usd).toFixed(2);
    if (m('bDeposits') > 0) {
        const log = topups();
        log.push({ kind: 'out', what: 'usd', date: todayTR(), try: -cost, f, usd: rate, u: usd });
        $('topupLog').value = JSON.stringify(log);
        $('bDeposits').value = TRY.format(Math.max(0, m('bDeposits') - cost / f));
        $('bUsd').value = (m('bUsd') + cost / f / Math.max(n('usdBase'), .0001)).toFixed(2)
    }
    $('buyUsdAmt').value = '0';
    $('buyUsdRate').value = '';
    calc()
};
// v5.8: buying USD ETFs, either from the deposit (the money moves, so it is counted once)
// or with new money such as a super lump sum (added to the baseline too, so it does not flatter Investable PPI)
$('buyEtf').onclick = () => {
    const usd = pm($('etfBuyUsd').value),
        rate = pm($('etfBuyRate').value) > 0 ? pm($('etfBuyRate').value) : n('usdTry'),
        cost = usd * rate,
        fromDep = $('etfFrom').value === 'deposit',
        f = cumFactor(),
        shownUsd = usd.toLocaleString('en-AU', { maximumFractionDigits: 2 });
    if (!(usd > 0 && rate > 0)) return alert('Enter the dollars invested and the USD/TRY rate.');
    if (fromDep && cost > m('deposits')) return alert('That is more than your term deposit holds. Check the amount, or update the deposit balance first.');
    if (!confirm(fromDep ? `Invest US$${shownUsd} in ETFs at ${rate} = ${TRY.format(cost)}, paid from your term deposit?` : `Add US$${shownUsd} of new money (${TRY.format(cost)}) to your ETFs and baseline?`)) return;
    if (fromDep) $('deposits').value = TRY.format(m('deposits') - cost);
    $('etfUsd').value = (m('etfUsd') + usd).toFixed(2);
    if (m('bDeposits') > 0) {
        const log = topups();
        log.push({ kind: fromDep ? 'out' : 'add', what: 'etf', date: todayTR(), try: fromDep ? -cost : cost, f, usd: rate, u: usd });
        $('topupLog').value = JSON.stringify(log);
        if (fromDep) $('bDeposits').value = TRY.format(Math.max(0, m('bDeposits') - cost / f));
        $('bEtf').value = (m('bEtf') + cost / f / Math.max(n('usdBase'), .0001)).toFixed(2)
    }
    $('etfBuyUsd').value = '0';
    $('etfBuyRate').value = '';
    calc()
};
async function goldPrice(force) {
    try {
        const q = await fetch('/api/gold' + (force === true ? '?_=' + Date.now() : ''));
        if (!q.ok) throw 0;
        const d = await q.json();
        $('goldUsdOz').value = d.price;
        $('goldStatus').textContent = 'Indicative XAU/USD loaded';
        $('goldUpdated').textContent = d.computedAt || '';
        calc()
    } catch (e) {
        $('goldStatus').textContent = 'Gold price unavailable — enter manually'
    }
}
$('refreshGold').onclick = () => goldPrice(true);
goldPrice();
async function official(force = false) {
    const key = 'rcc-v40-official';
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem(key) || 'null') } catch (e) {}
    if (!force && cache && Date.now() - cache.checked < 86400000) return apply(cache);
    const bust = force ? '?_=' + Date.now() : '',
        d = { checked: Date.now() };
    try {
        const q = await fetch('/api/rates' + bust);
        if (q.ok) d.fx = await q.json()
    } catch (e) {}
    try {
        const q = await fetch('/api/inflation' + bust);
        if (q.ok) d.cpi = await q.json()
    } catch (e) {}
    if (d.fx || d.cpi) localStorage.setItem(key, JSON.stringify(d));
    apply(d)
}

function apply(d) {
    if ($('autoData').checked && d.fx) {
        if (d.fx.AUD) $('audTry').value = d.fx.AUD; // v5.8: a missing currency no longer blanks the field
        if (d.fx.USD) $('usdTry').value = d.fx.USD
    }
    if ($('autoData').checked && d.cpi) {
        $('inflation').value = d.cpi.annual;
        if (d.cpi.index) $('latestCpi').value = d.cpi.index
    }
    const miss = [!d.fx && 'exchange rates', !d.cpi && 'CPI'].filter(Boolean);
    $('dataBanner').hidden = !($('autoData').checked && miss.length);
    $('dataBanner').textContent = `Live ${miss.join(' and ')} could not be loaded. The values shown are the last saved or manually entered ones and may be out of date.`;
    $('updated').textContent = d.checked ? 'Market data checked ' + new Date(d.checked).toLocaleString('en-AU') : 'Market data not loaded';
    calc()
}
const planIds = () => ids.filter(id => !['syncId', 'syncPassphrase', 'autoSync', 'viewMode', 'lang'].includes(id) && $(id).type !== 'file' && !id.startsWith('qs'));

function planData() {
    return Object.fromEntries(planIds().map(id => [id, $(id).type === 'checkbox' ? $(id).checked : $(id).value]))
}

function applyPlan(data) {
    const allowed = new Set(planIds());
    for (const [id, v] of Object.entries(data || {})) {
        if (!allowed.has(id)) continue;
        const e = $(id);
        if (e.type === 'checkbox') e.checked = !!v;
        else if (e.tagName === 'SELECT') {
            if ([...e.options].some(o => o.value === String(v))) e.value = v
        } else if (typeof v === 'string' || typeof v === 'number') e.value = v
    }
    document.querySelectorAll('.money').forEach(fmt);
    lock();
    calc()
}
$('exportData').onclick = () => {
    const blob = new Blob([JSON.stringify({
            app: 'Retirement Control Centre',
            version: APP_VERSION + ' Türkiye Edition',
            savedAt: new Date().toISOString(),
            data: planData()
        }, null, 2)], {
            type: 'application/json'
        }),
        a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'retirement-control-centre-turkiye-backup.json';
    a.click();
    URL.revokeObjectURL(a.href)
};
$('importData').onchange = async e => {
    try {
        const data = JSON.parse(await e.target.files[0].text());
        if (!data.data) throw 0;
        if (confirm('Replace current values with this backup?')) applyPlan(data.data)
    } catch (_) {
        alert('This backup file is not valid.')
    }
    e.target.value = ''
};
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))),
    unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)),
    hex = a => [...a].map(x => x.toString(16).padStart(2, '0')).join(''),
    cvGet = k => { try { return +(JSON.parse(localStorage.getItem('rcc-cv') || '{}')[k]) || 0 } catch (e) { return 0 } },
    cvSet = (k, v) => { try { const o = JSON.parse(localStorage.getItem('rcc-cv') || '{}'); o[k] = v; localStorage.setItem('rcc-cv', JSON.stringify(o)) } catch (e) {} };
// One PBKDF2 run yields: bytes 0-31 AES key | 32-63 server lookup key | 64-95 write token.
// The server key now depends on the passphrase too, so the Sync ID alone is no longer enough to read or overwrite anything.
async function syncIdentity() {
    const id = $('syncId').value.trim(),
        pass = $('syncPassphrase').value;
    if (id.length < 6) throw Error('Sync ID must be at least 6 characters.');
    if (pass.length < 10) throw Error('Passphrase must be at least 10 characters.');
    const enc = new TextEncoder(),
        material = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']),
        bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('RCC:' + id), iterations: 210000, hash: 'SHA-256' }, material, 768)),
        key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
        legacyKey = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(id))));
    return { syncKey: hex(bits.slice(32, 64)), writeToken: hex(bits.slice(64, 96)), legacyKey, key }
}

function syncState(t, k = '') {
    $('syncStatus').textContent = t;
    $('syncStatus').className = 'sync-status ' + k
}
async function saveCloud() {
    try {
        syncState('Encrypting and saving…');
        const { syncKey, writeToken, key } = await syncIdentity(),
            iv = crypto.getRandomValues(new Uint8Array(12)),
            plain = new TextEncoder().encode(JSON.stringify({ updatedAt: new Date().toISOString(), data: planData() })),
            cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain),
            q = await fetch('/api/sync', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ syncKey, writeToken, baseVersion: cvGet(syncKey), payload: { iv: b64(iv), ciphertext: b64(cipher) } })
            }),
            d = await q.json();
        if (q.status === 409) throw Error('The cloud copy is newer (saved ' + new Date(d.updatedAt).toLocaleString('en-AU') + '). Press "Load from cloud" first so this device does not overwrite it.');
        if (!q.ok) throw Error(d.error);
        cvSet(syncKey, d.version);
        syncState('Saved to cloud: ' + new Date(d.updatedAt).toLocaleString('en-AU'), 'ok')
    } catch (e) {
        syncState(e.message || 'Cloud save failed.', 'error')
    }
}
async function loadCloud() {
    try {
        syncState('Loading and decrypting…');
        const { syncKey, legacyKey, key } = await syncIdentity();
        let q = await fetch('/api/sync?key=' + syncKey),
            d = await q.json(),
            legacy = false;
        if (q.status === 404) { // data saved by v4.1 lives under the old Sync-ID-only key
            q = await fetch('/api/sync?key=' + legacyKey);
            d = await q.json();
            legacy = q.ok
        }
        if (q.status === 404) throw Error('No cloud data found for this Sync ID and passphrase. Check that both match exactly what you used on the other device.');
        if (!q.ok) throw Error(d.error);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(d.payload.iv) }, key, unb64(d.payload.ciphertext)),
            plan = JSON.parse(new TextDecoder().decode(plain));
        if (!confirm('Replace the values on this device with the cloud copy saved ' + new Date(plan.updatedAt).toLocaleString('en-AU') + '?')) return syncState('Load cancelled. Nothing was changed.');
        applyPlan(plan.data);
        if (!legacy) cvSet(syncKey, d.version);
        syncState('Loaded cloud data: ' + new Date(plan.updatedAt).toLocaleString('en-AU') + (legacy ? ' (older format: press "Save to cloud" to upgrade it)' : ''), 'ok')
    } catch (e) {
        syncState(e.name === 'OperationError' ? 'Incorrect passphrase.' : e.message || 'Cloud load failed.', 'error')
    }
}
$('saveCloud').onclick = saveCloud;
$('loadCloud').onclick = loadCloud;
let syncTimer;
planIds().forEach(id => {
    $(id).addEventListener('change', () => {
        if ($('autoSync').checked && $('syncPassphrase').value) {
            clearTimeout(syncTimer);
            syncTimer = setTimeout(saveCloud, 1500)
        } else if ($('autoSync').checked) syncState('Auto-save is waiting for your passphrase (it is no longer stored on this device).', 'error')
    })
});

function confidence() {
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem('rcc-v40-official') || 'null') } catch (e) {}
    const age = cache ? Date.now() - cache.checked : null;
    $('dataConfidence').innerHTML = row('Currency and CPI', cache ? (age < 86400000 ? 'Cached less than 24 hours' : 'Cached over 24 hours') : 'Not yet loaded') + row('Deposit rate', 'Manual input') + row('Gold price', n('goldUsdOz') > 0 ? 'Loaded or manually entered' : 'Not available') + row('Connection', navigator.onLine ? 'Online' : 'Offline')
}
window.addEventListener('online', confidence);
window.addEventListener('offline', confidence);
setInterval(confidence, 60000);
confidence();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
let deferredPrompt;
window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    $('installApp').hidden = false
});
$('installApp').onclick = async () => {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
        $('installApp').hidden = true
    }
};
$('refresh').onclick = () => official(true);
// Advanced fields: hidden in the Simple view (their values still count in every calculation)
['gold', 'goldGrams', 'usdHoldings', 'bankName', 'dayCountBasis', 'usdSafetyTarget', 'usdTryStress', 'usdBase', 'baseCpi', 'latestCpi', 'cumInflation', 'autoCum', 'pjWifeIdx', 'superAudRate', 'superLumpCost']
.forEach(id => $(id).closest('label').classList.add('adv'));
[$('baselineFields').closest('article'), $('applyGold').closest('article'), $('setCpiBase')].forEach(e => e.classList.add('adv'));
$('viewMode').addEventListener('change', () => { $('dashDetails').open = $('viewMode').value === 'detailed' });
$('dashDetails').open = $('viewMode').value === 'detailed';
$('qsGo').onclick = () => {
    const funds = pm($('qsFunds').value),
        rate = n('qsRate') > 0 ? n('qsRate') : n('audTry');
    if (!(funds > 0 && rate > 0)) return alert('Enter the AUD you have sent so far, and the AUD/TRY rate.');
    $('fundsAud').value = AUD.format(funds);
    $('initialRate').value = rate;
    document.querySelectorAll('#capital .money').forEach(e => { if (e.id !== 'fundsAud') e.value = '0' });
    if (n('qsDeposit') > 0) $('depositRate').value = n('qsDeposit');
    if ($('qsStart').value) $('startDate').value = $('qsStart').value;
    document.querySelectorAll('#expenses .expense').forEach(e => e.value = '0');
    $('other').value = TRY.format(pm($('qsExpenses').value));
    $('wifeIncome').value = TRY.format(pm($('qsWife').value));
    calc();
    $('applySetup').onclick()
};
if (ED.id === 'family') $('qsGo').onclick = familyQuick;
$('qsSkip').onclick = () => { try { localStorage.setItem('rcc-qs', '1') } catch (e) {} calc() };
$('addReminder').onclick = () => {
    const r = renewal();
    if (!r) return alert('Enter the date the deposit was placed or last renewed first.');
    const ymd = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'),
        end = new Date(r.date);
    end.setDate(end.getDate() + 1);
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Retirement Control Centre//EN', 'BEGIN:VEVENT', 'UID:rcc-renewal-' + ymd(r.date) + '@rcc', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''), 'DTSTART;VALUE=DATE:' + ymd(r.date), 'DTEND;VALUE=DATE:' + ymd(end), 'SUMMARY:Term deposit renews: check the new rate', 'BEGIN:VALARM', 'TRIGGER:-P3D', 'ACTION:DISPLAY', 'DESCRIPTION:Deposit renews in 3 days', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'),
        a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'deposit-renewal.ics';
    a.click();
    URL.revokeObjectURL(a.href)
};
lock();
official();
show('dashboard');
calc();
