(()=>{'use strict';
const root=document.querySelector('[data-ds-needs-tool]');if(!root)return;
const $=s=>root.querySelector(s);
const fields=['income','years','debts','goals','resources','coverage','currency'];
const values={};
const money=(n,currency)=>new Intl.NumberFormat(undefined,{style:'currency',currency,maximumFractionDigits:0}).format(Math.max(0,Math.round(n||0)));
function read(){fields.forEach(k=>{const el=$('[name="'+k+'"]');values[k]=k==='currency'?el.value:Math.max(0,Number(el.value)||0);});}
function update(){
 read();
 const incomeSupport=values.income*values.years;
 const target=incomeSupport+values.debts+values.goals;
 const available=values.resources+values.coverage;
 const gap=Math.max(0,target-available);
 const cur=values.currency;
 $('[data-out-target]').textContent=money(target,cur);
 $('[data-out-existing]').textContent=money(available,cur);
 $('[data-out-gap]').textContent=money(gap,cur);
 $('[data-line-income]').textContent=money(incomeSupport,cur);
 $('[data-line-debts]').textContent=money(values.debts,cur);
 $('[data-line-goals]').textContent=money(values.goals,cur);
 $('[data-line-resources]').textContent='− '+money(values.resources,cur);
 $('[data-line-coverage]').textContent='− '+money(values.coverage,cur);
 $('[data-needs-summary]').textContent=gap>0?'Your example shows a potential gap of '+money(gap,cur)+'. A full needs analysis may produce a different result.':'Your example does not show a positive gap using these entries. Other needs, assumptions or future changes may alter the result.';
}
fields.forEach(k=>$('[name="'+k+'"]').addEventListener('input',update));
fields.forEach(k=>$('[name="'+k+'"]').addEventListener('change',update));
update();
})();