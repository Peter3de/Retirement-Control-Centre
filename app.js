
const ids=[...document.querySelectorAll('input')].map(x=>x.id);const $=id=>document.getElementById(id);
const defaults=Object.fromEntries(ids.map(id=>[id,$(id).value]));
function parseMoney(v){return Number(String(v).replace(/[^0-9.-]/g,''))||0}
const tryFmt=new Intl.NumberFormat('en-AU',{style:'currency',currency:'TRY',maximumFractionDigits:0});
const audFmt=new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD',maximumFractionDigits:0});
const pct=n=>`${n>=0?'+':''}${n.toFixed(1)}%`; const n=id=>parseFloat($(id).value)||0; const m=id=>parseMoney($(id).value);
function formatField(el){const v=parseMoney(el.value);el.value=el.classList.contains('aud-money')?audFmt.format(v):tryFmt.format(v)}
function save(){const data=Object.fromEntries(ids.map(id=>[id,$(id).value]));localStorage.setItem('rcc-v12',JSON.stringify(data))}
function load(){try{const d=JSON.parse(localStorage.getItem('rcc-v12'));if(d)ids.forEach(id=>{if(d[id]!==undefined)$(id).value=d[id]})}catch(e){}}
function row(label,value){return `<p><span>${label}</span><strong>${value}</strong></p>`}
function calculate(){
 const expenseEls=[...document.querySelectorAll('.expense')], monthly=expenseEls.reduce((s,e)=>s+parseMoney(e.value),0), annual=monthly*12;
 const apartment=m('apartment'),deposits=m('deposits'),gold=m('gold'),aud=m('audHoldings'),audTry=Math.max(n('audTry'),.0001);
 const currentTRY=apartment+deposits+gold+(aud*audTry),base=m('baseline'),adjBase=base*(1+n('cumInflation')/100),ppi=adjBase?currentTRY/adjBase*100:100;
 const gross=deposits*n('depositRate')/100,net=gross*(1-n('withholding')/100),wifeAnnual=m('wifeIncome')*12,need=Math.max(annual-wifeAnnual,1),coverage=net/need,realRate=((1+n('depositRate')*(1-n('withholding')/100)/100)/(1+n('inflationRate')/100)-1)*100;
 const fx=[['AUD',n('audTry'),n('audTryBase')],['USD',n('usdTry'),n('usdTryBase')],['EUR',n('eurTry'),n('eurTryBase')]].map(x=>({...{name:x[0]},change:x[2]?((x[1]/x[2])-1)*100:0}));
 const weakening=fx.filter(x=>x.change>=5).length;let status='GREEN',cls='status-green',action='No allocation change triggered. Continue monthly monitoring.';
 if(realRate<5||weakening>=1){status='YELLOW';cls='status-yellow';action='Review deposit margin and currency moves; do not act on one indicator alone.'}
 if(realRate<3||weakening>=2){status='ORANGE';cls='status-orange';action='Consider a staged shift of 10–20% from TRY deposits into AUD, gold or diversified assets.'}
 if(realRate<0||ppi<100||fx.every(x=>x.change>=15)){status='RED';cls='status-red';action='Purchasing power or currency conditions require prompt professional review and a staged defensive reallocation.'}
 const interval=Math.max(1,n('vehicleInterval')),cost=m('vehicleCost'),infl=n('vehicleInflation')/100,trade=Math.min(100,Math.max(0,n('tradeIn')))/100,futureCost=cost*Math.pow(1+infl,interval),netCost=futureCost*(1-trade),fund=m('vehicleFund'),monthlyVehicle=Math.max(netCost-fund,0)/(interval*12),nextAge=n('currentAge')+interval;
 $('expenseMonthly').textContent=tryFmt.format(monthly);$('expenseAnnual').textContent=tryFmt.format(annual);$('monthlyOut').textContent=tryFmt.format(monthly);
 $('currentWorthOut').textContent=tryFmt.format(currentTRY);$('ppiOut').textContent=ppi.toFixed(1);$('overallStatus').textContent=status;$('overallStatus').className=cls;
 $('depositResults').innerHTML=row('Gross annual interest',tryFmt.format(gross))+row('Estimated net annual interest',tryFmt.format(net))+row('Exact real return',pct(realRate))+row('Expense coverage',`${coverage.toFixed(2)}×`)+row('Required from investments',tryFmt.format(need));
 $('currencyResults').innerHTML=fx.map(x=>row(`${x.name}/TRY vs baseline`,pct(x.change))).join('')+row('Portfolio value in AUD',audFmt.format(currentTRY/audTry));
 $('vehicleResults').innerHTML=row('Next replacement age',nextAge.toFixed(0))+row('Projected vehicle price',audFmt.format(futureCost))+row('Net after trade-in',audFmt.format(netCost))+row('Suggested monthly sinking fund',audFmt.format(monthlyVehicle));
 $('decisionResults').innerHTML=row('Overall alert',`<span class="${cls}">${status}</span>`)+row('Recommended response',action)+row('Baseline real gain/loss',tryFmt.format(currentTRY-adjBase));
 save();
}
load();document.querySelectorAll('.money').forEach(el=>{formatField(el);el.addEventListener('focus',()=>{el.value=parseMoney(el.value)||''});el.addEventListener('blur',()=>{formatField(el);calculate()})});document.querySelectorAll('input').forEach(el=>el.addEventListener('input',calculate));$('reset').addEventListener('click',()=>{ids.forEach(id=>$(id).value=defaults[id]);localStorage.removeItem('rcc-v12');document.querySelectorAll('.money').forEach(formatField);calculate()});calculate();
