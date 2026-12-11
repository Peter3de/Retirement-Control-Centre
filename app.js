const $ = id => document.getElementById(id),
    inputs = [...document.querySelectorAll('input,select')],
    ids = inputs.map(x => x.id),
    def = Object.fromEntries(ids.filter(id => id !== 'syncPassphrase').map(id => [id, $(id).type === 'checkbox' ? $(id).checked : $(id).value]));
const persistIds = ids.filter(id => !['file', 'password'].includes($(id).type));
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

function fmt(e) {
    if (e.classList.contains('foreignMoney')) e.value = pm(e.value).toLocaleString('en-AU', {
        maximumFractionDigits: 2
    });
    else e.value = e.classList.contains('audMoney') ? AUD.format(pm(e.value)) : TRY.format(pm(e.value))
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

function model() {
    let cumSource = 'manual';
    if ($('autoCum').checked) {
        if (n('baseCpi') > 0 && n('latestCpi') > 0) {
            $('cumInflation').value = ((n('latestCpi') / n('baseCpi') - 1) * 100).toFixed(2);
            cumSource = 'index'
        } else if ($('baselineDate').value) {
            // Fallback: compound the annual CPI over the time since the baseline date
            const yrs = Math.max(0, (Date.now() - new Date($('baselineDate').value + 'T00:00:00')) / (365.25 * 864e5));
            $('cumInflation').value = ((Math.pow(1 + n('inflation') / 100, yrs) - 1) * 100).toFixed(2);
            cumSource = 'estimate'
        }
    }
    const aud = Math.max(n('audTry'), .0001),
        monthly = [...document.querySelectorAll('.expense')].reduce((s, e) => s + pm(e.value), 0),
        annual = monthly * 12,
        funds = m('fundsAud') * n('initialRate'),
        uses = m('purchaseApartment') + m('purchaseVehicle') + m('purchaseFurnishings') + m('setupCosts') + m('cashReserve'),
        proposed = Math.max(funds - uses, 0),
        goldValue = n('goldGrams') > 0 && n('goldUsdOz') > 0 ? n('goldGrams') / 31.1034768 * n('goldUsdOz') * Math.max(n('usdTry'), 0) : m('gold'),
        personal = m('apartment') + m('vehicle') + m('furnishings'),
        invest = m('deposits') + m('currentCash') + goldValue + m('audHoldings') * aud + m('usdHoldings') * Math.max(n('usdTry'), .0001) + m('eurHoldings') * Math.max(n('eurTry'), .0001),
        total = personal + invest,
        bp = m('bApartment') + m('bVehicle') + m('bFurnishings'),
        bi = m('bDeposits') + m('bCash') + m('bGold') + m('bAud') * Math.max(n('audBase'), .0001) + m('bUsd') * Math.max(n('usdBase'), .0001) + m('bEur') * Math.max(n('eurBase'), .0001),
        factor = 1 + n('cumInflation') / 100,
        totalPpi = bp + bi > 0 ? total / ((bp + bi) * factor) * 100 : 0,
        invPpi = bi > 0 ? invest / (bi * factor) * 100 : 0,
        netRate = n('depositRate') * (1 - n('withholding') / 100),
        termDays = $('depositTerm').value === 'custom' ? Math.max(1, n('customTermDays')) : Math.max(1, n('depositTerm')),
        dayBasis = Math.max(1, n('dayCountBasis')),
        termInterest = m('deposits') * netRate / 100 * termDays / dayBasis,
        annualInterest = m('deposits') * netRate / 100 * 365 / dayBasis,
        monthlyInterest = $('includeInterest').checked ? annualInterest / 12 : 0,
        wifeCounted = m('wifeIncome') * Math.min(100, Math.max(0, n('wifeShare'))) / 100,
        cashIn = wifeCounted + m('otherIncome') + monthlyInterest,
        surplus = cashIn - monthly,
        roll = surplus > 0 ? surplus * Math.min(100, Math.max(0, n('rollPercent'))) / 100 : 0,
        drawdown = surplus < 0 ? -surplus : 0,
        real = ((1 + netRate / 100) / (1 + n('inflation') / 100) - 1) * 100,
        fx = [
            ['AUD', n('audTry'), n('audBase')],
            ['USD', n('usdTry'), n('usdBase')],
            ['EUR', n('eurTry'), n('eurBase')]
        ].map(x => ({
            name: x[0],
            change: x[2] ? (x[1] / x[2] - 1) * 100 : 0,
            // TRY's loss against the currency AFTER removing cumulative inflation (real terms)
            real: x[2] ? ((x[1] / x[2]) / factor - 1) * 100 : 0
        })),
        weak = fx.filter(x => x.real >= 5).length,
        goldOz = $('goldUnit').value === 'g' ? Math.max(0, n('goldQuantity')) / 31.1034768 : Math.max(0, n('goldQuantity')),
        goldSpotUsd = goldOz * Math.max(0, n('goldUsdOz')),
        goldSpotTry = goldSpotUsd * Math.max(n('usdTry'), 0),
        goldTotalTry = goldSpotTry * (1 + (Math.max(0, n('goldPremium')) + Math.max(0, n('goldFees'))) / 100),
        depositUsd = m('deposits') / Math.max(n('usdTry'), .0001),
        // original baseline deposit at the baseline rate, plus each top-up at the USD/TRY rate of the day it arrived
        openingDepositUsd = Math.max(0, m('bDeposits') - topups().reduce((a, t) => a + t.try / t.f, 0)) / Math.max(n('usdBase'), .0001) + topups().reduce((a, t) => a + (t.usd > 0 ? t.try / t.usd : 0), 0),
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
        aud,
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
        cashIn,
        wifeCounted,
        surplus,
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
        usdSafetyGapTry
    }
}

function calc() {
    const x = model();
    const over = Math.max(x.uses - x.funds, 0);
    const tl = topups();
    $('topupList').innerHTML = tl.length ? tl.map(t => row(`${esc(t.date)}: ${AUD.format(t.aud)} at ${t.rate}`, TRY.format(t.try))).join('') + row('Total received after the baseline', TRY.format(tl.reduce((a, t) => a + t.try, 0))) : '<p class="note">No top-ups recorded yet.</p>';
    $('allocation').innerHTML = row('Starting capital in TRY', TRY.format(x.funds)) + row('Purchases, costs and reserve', TRY.format(x.uses)) + row('Proposed opening deposit', TRY.format(x.proposed)) + (over > 0 ? row('⚠ Purchases exceed funds by', TRY.format(over)) : '') + row('Difference from baseline deposit', TRY.format(m('bDeposits') - x.proposed));
    $('expenseResult').innerHTML = row('Monthly total', TRY.format(x.monthly)) + row('Annual total', TRY.format(x.annual));
    $('depositResult').innerHTML = row('Selected deposit term', `${x.termDays} days`) + row('Estimated net interest at maturity', TRY.format(x.termInterest)) + row('Monthly planning equivalent', TRY.format(x.monthlyInterest)) + row('Monthly cash income', TRY.format(x.cashIn)) + row('Monthly expenses', TRY.format(x.monthly)) + row(x.surplus >= 0 ? 'Unspent balance' : 'Shortfall', TRY.format(Math.abs(x.surplus))) + row('Rolled into deposit', TRY.format(x.roll)) + (x.drawdown > 0 ? row('Withdrawn from deposit to cover shortfall', TRY.format(x.drawdown)) : '') + row('Projected next deposit', TRY.format(Math.max(0, m('deposits') + x.roll - x.drawdown)));
    $('currencyResult').innerHTML = x.fx.map(y => row(`${y.name}/TRY vs baseline`, `${y.change>=0?'+':''}${y.change.toFixed(1)}% nominal · ${y.real>=0?'+':''}${y.real.toFixed(1)}% real`)).join('') + '<p class="note">Status flags a currency only when TRY has lost 5%+ against it after removing cumulative inflation.</p>';
    $('position').innerHTML = row('Day-one baseline', TRY.format(x.bp + x.bi)) + row('Inflation-adjusted baseline', TRY.format((x.bp + x.bi) * (1 + n('cumInflation') / 100))) + row('Current net worth', TRY.format(x.total)) + row('Total PPI (incl. personal assets)', x.bp + x.bi > 0 ? x.totalPpi.toFixed(1) : 'Not established');
    $('cashflow').innerHTML = row('Monthly cash income', TRY.format(x.cashIn)) + row('Monthly expenses', TRY.format(x.monthly)) + row(x.surplus >= 0 ? 'Unspent surplus' : 'Shortfall', TRY.format(Math.abs(x.surplus))) + (x.wifeCounted > 0 ? row(x.surplus - x.wifeCounted >= 0 ? 'Surplus without her income' : 'Shortfall without her income', TRY.format(Math.abs(x.surplus - x.wifeCounted))) : '') + row(x.drawdown > 0 ? 'Drawdown from term deposit' : 'Rollover to term deposit', TRY.format(x.drawdown > 0 ? x.drawdown : x.roll));
    $('assetSummary').innerHTML = row('Apartment', TRY.format(m('apartment'))) + row('Term deposit', TRY.format(m('deposits'))) + row('Cash reserve', TRY.format(m('currentCash'))) + row('Gold', (n('goldGrams') > 0 ? n('goldGrams') + ' g · ' : '') + TRY.format(x.goldValue)) + row('AUD holdings', `${AUD.format(m('audHoldings'))} · ${TRY.format(m('audHoldings')*Math.max(n('audTry'),0))}`) + row('USD holdings', `US$${m('usdHoldings').toLocaleString('en-AU',{maximumFractionDigits:2})} · ${TRY.format(m('usdHoldings')*Math.max(n('usdTry'),0))}`) + row('EUR holdings', `€${m('eurHoldings').toLocaleString('en-AU',{maximumFractionDigits:2})} · ${TRY.format(m('eurHoldings')*Math.max(n('eurTry'),0))}`) + row('Total investable capital', TRY.format(x.invest)) + row('Total net worth', TRY.format(x.total));
    const complete = x.bi > 0, // the investable baseline is what PPI and status depend on; personal assets may legitimately be 0 for now
        pre = $('startDate').value && new Date() < new Date($('startDate').value + 'T00:00:00');
    let base = 'GREY';
    if (complete && !pre) base = x.invPpi >= 100 ? 'GREEN' : x.invPpi >= 95 ? 'YELLOW' : x.invPpi >= 90 ? 'ORANGE' : 'RED';
    let dep = x.real < 0 ? 'RED' : x.surplus < 0 ? 'ORANGE' : 'GREEN',
        cur = x.weak === 0 ? 'GREEN' : x.weak === 1 ? 'YELLOW' : x.weak === 2 ? 'ORANGE' : 'RED';
    const arr = [base, dep, cur],
        reds = arr.filter(z => z === 'RED').length;
    let overall = pre || !complete ? 'GREY' : reds >= 2 ? 'RED' : reds === 1 || arr.includes('ORANGE') ? 'ORANGE' : arr.includes('YELLOW') ? 'YELLOW' : 'GREEN';
    const allAlerts = [
            [`Investable PPI ${x.invPpi.toFixed(1)}`, x.bi <= 0 || x.invPpi >= 100],
            [`Real return ${x.real.toFixed(1)}%`, x.real >= 0],
            [`${x.surplus>=0?'Monthly surplus':'Monthly shortfall'} ${TRY.format(Math.abs(x.surplus))}`, x.surplus >= 0],
            [x.weak ? 'Currency movement requires review' : 'Currency movement within range', !x.weak]
        ],
        detailed = $('viewMode').value === 'detailed',
        shownAlerts = detailed ? allAlerts : allAlerts.filter(a => !a[1]);
    document.body.dataset.mode = detailed ? 'detailed' : 'simple';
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
    $('coverageKpi').textContent = x.annual ? `${(x.annualInterest/x.annual).toFixed(2)}×` : '—';
    $('investKpi').textContent = TRY.format(x.invest);
    $('investChange').textContent = `${x.invest-x.bi>=0?'+':''}${TRY.format(x.invest-x.bi)} from opening`;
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
        ['Inflation tracking', x.cumSource !== 'manual' || n('cumInflation') > 0, 'Set a Baseline date (or both CPI indices), or enter cumulative inflation, under Currency & CPI'],
        ['Withholding (stopaj) entered', n('withholding') > 0 && n('withholding') < 100, 'Enter your bank\'s withholding % under Investments'],
        ['Purchases within funds', x.uses <= x.funds, 'Reduce purchases or increase funds in Capital setup']
    ];
    const badChecks = checks.filter(c => !c[1]).length;
    $('detailsSummary').textContent = 'More detail' + (badChecks ? ` · ${badChecks} check${badChecks>1?'s':''} need${badChecks>1?'':'s'} attention` : '');
    $('calculationChecks').innerHTML = checks.map(([a, ok, hint]) => row(a, `<span class="${ok?'check-ok':'check-warn'}">${ok?'Valid':hint||'Check input'}</span>`)).join('');
    project(x);
    save();
    return x
}


// ---------- Scenario projection ----------
let pjLast = null;
function pjRun(x, withWife) {
    const N = +$('pjMonths').value || 24,
        infl = ($('pjInfl').value === '' ? n('inflation') : n('pjInfl')) / 100,
        dep = n('pjDep') / 100,
        w = Math.min(100, Math.max(0, n('withholding'))) / 100,
        k = Math.max(0, Math.round(n('pjRate1Months'))),
        move = Math.max(1, Math.round(n('pjMove')) || 1),
        wifeFrom = Math.max(1, Math.round(n('pjWifeFrom')) || 1),
        fxNow = Math.max(n('audTry'), 0),
        tr = {};
    $('pjTransfers').value.split(',').forEach(p => {
        const [mo, amt] = p.split(':'),
            t = Math.round(pm(mo)),
            a = pm(amt);
        if (t >= 1 && t <= N && a > 0) tr[t] = (tr[t] || 0) + a * fxNow * Math.pow(1 + dep, t / 12)
    });
    let B = m('deposits'),
        paidReal = B,
        depleted = null;
    const rows = [];
    for (let t = 1; t <= N; t++) {
        const D = Math.pow(1 + infl, t / 12),
            idx = $('pjWifeIdx').checked ? Math.pow(1 + infl, (t - 1) / 12) : 1;
        if (tr[t]) {
            B += tr[t];
            paidReal += tr[t] / Math.pow(1 + infl, (t - 1) / 12)
        }
        B += B * ((t <= k ? n('pjRate1') : n('pjRate2')) / 100 * (1 - w)) / 12;
        if (t >= move) B -= x.monthly * Math.pow(1 + infl, (t - 1) / 12) - m('otherIncome');
        if (withWife && t >= wifeFrom) B += x.wifeCounted * idx;
        if (B < 0) {
            B = 0;
            if (depleted === null) depleted = t
        }
        rows.push({ t, B, real: B / D, aud: fxNow > 0 ? B / (fxNow * Math.pow(1 + dep, t / 12)) : 0 })
    }
    const end = rows[N - 1];
    return { rows, depleted, end, change: paidReal > 0 ? (end.real / paidReal - 1) * 100 : 0, N, infl, w }
}

function project(x) {
    const a = pjRun(x, true),
        b = pjRun(x, false),
        col = r => [row('Balance at the end', TRY.format(r.end.B)), row('In today\'s lira', TRY.format(r.end.real)), row('In AUD (at the assumed depreciation)', AUD.format(r.end.aud)), row('Real change vs money paid in, after spending', `${r.change>=0?'+':''}${r.change.toFixed(1)}%`), row('Runway', r.depleted ? `Runs out in month ${r.depleted}` : `Lasts all ${r.N} months`)].join('');
    pjLast = { a, b };
    let tbl = '<table class="pj-table"><tr><th>Month</th><th>With her income</th><th>Without</th></tr>';
    for (let t = 3; t <= a.N; t += 3) tbl += `<tr><td>${t}</td><td>${TRY.format(a.rows[t-1].real)}</td><td>${TRY.format(b.rows[t-1].real)}</td></tr>`;
    const hi = Math.max(...a.rows.concat(b.rows).map(r => r.real)),
        X = i => 10 + i / Math.max(1, a.N - 1) * 280,
        Y = v => 110 - v / Math.max(1, hi) * 100,
        line = (r, c) => `<polyline fill="none" stroke="${c}" stroke-width="2" points="${r.rows.map((q, i) => X(i).toFixed(1) + ',' + Y(q.real).toFixed(1)).join(' ')}"/>`;
    $('pjOut').innerHTML = `<h3>With her income</h3>${col(a)}<h3>Without her income</h3>${col(b)}<p class="note">Gross rate needed just to keep pace with ${(a.infl*100).toFixed(1)}% inflation after stopaj: about ${(a.infl*100/(1-a.w)).toFixed(1)}%. Transfers convert at the AUD/TRY rate you set, weakening by the assumed depreciation. Expenses rise with inflation. Cash, gold and foreign holdings are not included.</p>` + tbl + '</table><p class="note">Deposit in today\'s lira.</p>';
    $('pjChart').innerHTML = `<svg viewBox="0 0 300 130" role="img" aria-label="Deposit in today's lira, with and without her income"><line x1="10" y1="110" x2="290" y2="110" stroke="#9aa8b8" stroke-width=".5"/>${line(b,'#c93434')}${line(a,'#178255')}<text x="10" y="9" font-size="8" fill="currentColor">${TRY.format(hi)}</text><text x="10" y="126" font-size="8" fill="currentColor">Month 1</text><text x="290" y="126" font-size="8" text-anchor="end" fill="currentColor">Month ${a.N}</text></svg><div class="pj-legend"><span class="pill green">With her income</span><span class="pill red">Without</span></div>`
}

function show(id) {
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === id));
    document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === id));
    scrollTo(0, 0)
}
load();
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
        return Array.isArray(a) ? a.filter(t => t && typeof t === 'object' && +t.try > 0).slice(0, 200).map(t => ({ date: String(t.date || '').slice(0, 10), aud: +t.aud || 0, rate: +t.rate || 0, fees: +t.fees || 0, try: +t.try, f: +t.f > 0 ? +t.f : 1, usd: +t.usd || 0 })) : []
    } catch (e) { return [] }
}
$('addTopup').onclick = () => {
    if (!(m('bDeposits') > 0)) return alert('Create the baseline first with your first transfer, under Capital setup.');
    const aud = m('topupAud'),
        rate = n('topupRate') > 0 ? n('topupRate') : n('audTry'),
        net = aud * rate - m('topupFees'),
        f = 1 + n('cumInflation') / 100;
    if (!(aud > 0 && rate > 0)) return alert('Enter the AUD amount received and the AUD/TRY rate you got.');
    if (!(net > 0)) return alert('The fees exceed the amount received.');
    if (!confirm(`Add ${AUD.format(aud)} at ${rate} = ${TRY.format(net)} to your deposit and baseline?`)) return;
    const log = topups();
    log.push({ date: $('topupDate').value || new Date().toISOString().slice(0, 10), aud, rate, fees: m('topupFees'), try: net, f, usd: n('usdTry') });
    $('topupLog').value = JSON.stringify(log);
    $('deposits').value = TRY.format(m('deposits') + net);
    $('bDeposits').value = TRY.format(m('bDeposits') + net / f);
    $('topupAud').value = '0';
    $('topupFees').value = '0';
    calc()
};
$('undoTopup').onclick = () => {
    const log = topups(),
        t = log.pop();
    if (!t) return alert('There are no top-ups to undo.');
    if (!confirm(`Remove the top-up of ${AUD.format(t.aud)} (${TRY.format(t.try)}) from your deposit and baseline?`)) return;
    $('deposits').value = TRY.format(Math.max(0, m('deposits') - t.try));
    $('bDeposits').value = TRY.format(Math.max(0, m('bDeposits') - t.try / t.f));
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
            ['currentCash', 'bCash', m('cashReserve')]
        ]) {
        $(a).value = TRY.format(v);
        $(b).value = TRY.format(v)
    }
    // Snapshot the market context at day one so later changes are measured from here
    [
        ['audBase', 'audTry'],
        ['usdBase', 'usdTry'],
        ['eurBase', 'eurTry']
    ].forEach(([b, c]) => $(b).value = $(c).value);
    if (n('latestCpi') > 0) $('baseCpi').value = $('latestCpi').value;
    $('baselineDate').value = new Date().toISOString().slice(0, 10);
    $('topupLog').value = '[]';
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
        document.querySelectorAll('.money').forEach(fmt);
        lock();
        calc()
    }
}
$('resetSettings').onclick = resetAll;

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
    $('reportSummary').innerHTML = reportRow('Overall status', $('overall').textContent) + reportRow('Total net worth', TRY.format(x.total)) + reportRow('Investable capital', TRY.format(x.invest)) + reportRow('Total PPI', x.totalPpi.toFixed(1)) + reportRow('Investable PPI', x.invPpi.toFixed(1));
    $('reportCapital').innerHTML = reportRow('Apartment', TRY.format(m('apartment'))) + reportRow('Vehicle', TRY.format(m('vehicle'))) + reportRow('Furnishings', TRY.format(m('furnishings'))) + reportRow('Term deposit', TRY.format(m('deposits'))) + reportRow('Cash reserve', TRY.format(m('currentCash'))) + reportRow('Gold holdings', TRY.format(x.goldValue)) + reportRow('AUD holdings', `${AUD.format(m('audHoldings'))} / ${TRY.format(m('audHoldings')*Math.max(n('audTry'),0))}`) + reportRow('USD holdings', `US$${m('usdHoldings').toLocaleString('en-AU',{maximumFractionDigits:2})} / ${TRY.format(m('usdHoldings')*Math.max(n('usdTry'),0))}`) + reportRow('EUR holdings', `€${m('eurHoldings').toLocaleString('en-AU',{maximumFractionDigits:2})} / ${TRY.format(m('eurHoldings')*Math.max(n('eurTry'),0))}`);
    $('reportCash').innerHTML = reportRow('Monthly cash income', TRY.format(x.cashIn)) + reportRow('Monthly expenses', TRY.format(x.monthly)) + reportRow(x.surplus >= 0 ? 'Monthly surplus' : 'Monthly shortfall', TRY.format(Math.abs(x.surplus))) + reportRow('Planned deposit rollover', TRY.format(x.roll));
    $('reportDeposit').innerHTML = reportRow('Institution', esc($('bankName').value || 'Not specified')) + reportRow('Current deposit', TRY.format(m('deposits'))) + reportRow('Net annual rate', `${x.netRate.toFixed(2)}%`) + reportRow('Deposit term', `${x.termDays} days`) + reportRow('Day-count basis', `${x.dayBasis} days`) + reportRow('Net interest at maturity', TRY.format(x.termInterest)) + reportRow('Annualised net interest', TRY.format(x.annualInterest)) + reportRow('Exact real return', `${x.real.toFixed(2)}%`);
    $('reportUsdSafety').innerHTML = reportRow('TRY deposit', TRY.format(m('deposits'))) + reportRow('Opening deposit in USD', `US$${x.openingDepositUsd.toLocaleString('en-AU',{maximumFractionDigits:0})}`) + reportRow('Current deposit in USD', `US$${x.depositUsd.toLocaleString('en-AU',{maximumFractionDigits:0})}`) + reportRow('USD value change', `${x.depositUsdChange.toFixed(1)}%`) + reportRow('USD/TRY break-even', x.usdBreakEvenRate.toFixed(2)) + reportRow('Stress USD/TRY', n('usdTryStress').toFixed(2)) + reportRow('USD safety-net share', `${x.usdSafetyShare.toFixed(1)}%`);
    $('reportEconomy').innerHTML = reportRow('Annual CPI', `${n('inflation').toFixed(2)}%`) + reportRow('Cumulative inflation', `${n('cumInflation').toFixed(2)}%`) + reportRow('AUD/TRY', n('audTry').toFixed(4)) + reportRow('USD/TRY', n('usdTry').toFixed(4)) + reportRow('EUR/TRY', n('eurTry').toFixed(4));
    window.print()
}
$('printReport').onclick = printReport;
$('applyGold').onclick = () => {
    const x = model();
    if (x.goldOz <= 0) return alert('Enter a quantity to add.');
    const g = x.goldOz * 31.1034768;
    if (!confirm(`Add ${g.toFixed(2)} g of gold to your holdings (currently ${n('goldGrams').toFixed(2)} g)?`)) return;
    $('goldGrams').value = (n('goldGrams') + g).toFixed(2);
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
        $('audTry').value = d.fx.AUD;
        $('usdTry').value = d.fx.USD;
        $('eurTry').value = d.fx.EUR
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
const planIds = () => ids.filter(id => !['syncId', 'syncPassphrase', 'autoSync', 'viewMode'].includes(id) && $(id).type !== 'file');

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
            version: '4.5 Türkiye Edition',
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
['gold', 'goldGrams', 'audHoldings', 'usdHoldings', 'eurHoldings', 'bankName', 'dayCountBasis', 'usdSafetyTarget', 'usdTryStress', 'audBase', 'usdBase', 'eurBase', 'baseCpi', 'latestCpi', 'cumInflation', 'autoCum', 'pjWifeIdx']
.forEach(id => $(id).closest('label').classList.add('adv'));
[$('baselineFields').closest('article'), $('applyGold').closest('article'), $('setCpiBase')].forEach(e => e.classList.add('adv'));
$('viewMode').addEventListener('change', () => { $('dashDetails').open = $('viewMode').value === 'detailed' });
$('dashDetails').open = $('viewMode').value === 'detailed';
lock();
official();
calc();