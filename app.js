"use strict";
/* ===== CŒUR : dates (Europe/Paris), constantes, état, migrations ===== */
const SCHEMA = 1;
const TZ = 'Europe/Paris';
const HORIZON_PROVISOIRE = '2027-01-31'; // borne de planification, PAS une date d'examen

const STATUTS = ['Non commencé','À découvrir','En cours d’apprentissage','Compris mais non mémorisé','À consolider','À revoir','Maîtrisé'];
const METHODES = ['Lecture et compréhension','Fiche','Active recall','Flashcards','Exercices','QCM','Annales','Analyse de documents','Restitution de mémoire','Révision orale','Révision rapide','Comprendre la correction','Refaire le TD','Revoir le TP','Expliquer le TP','Faire en autonomie','Travail à rendre'];
/* Catégories : cours magistraux, travaux dirigés, travaux pratiques. Sans catégorie = CM (données d'avant la 1.2). */
const CATEGORIES = [['CM','Cours (CM)'],['TD','TD'],['TP','TP'],['AF','À faire (travail en autonomie)']];
const METHODES_CATEGORIE = ['Comprendre la correction','Refaire le TD','Revoir le TP','Expliquer le TP','Faire en autonomie','Travail à rendre'];
const MINUTES_DEFAUT = {CM:45,TD:60,TP:45,AF:60};
const kindOf = n => n&&['TD','TP','AF'].includes(n.kind_cat) ? n.kind_cat : 'CM';
/* « À faire » : un travail à réaliser une fois, pas une notion à mémoriser (ni rappel ni progression de révision) */
const STATUTS_AF = [['Non commencé','À faire'],['En cours d’apprentissage','En cours'],['Maîtrisé','Terminé']];
const statusLabel = n => kindOf(n)!=='AF' ? n.status : n.status==='Maîtrisé' ? 'Terminé' : n.status==='En cours d’apprentissage' ? 'En cours' : 'À faire';
const withKind = (kind,title) => kind==='AF' ? 'À faire · '+title : kind==='CM'||new RegExp('^'+kind+'(?![a-zà-ÿ])','i').test(title) ? title : kind+' · '+title;
const TYPES_DEVOIR = ['Compte rendu de TP','Compte rendu de TD','Rapport','Devoir maison','Exposé / présentation','Analyse d’article','Dossier / projet','Autre'];
const STATUTS_DEVOIR = ['À faire','En cours','À relire','Rendu'];
const EPREUVES = ['QCM','Rédaction','Analyse de documents','Exercices','Oral','Mixte'];
const TYPES_EV = ['Cours','TD','TP','Travail salarié','Transports','Rendez-vous','Sortie entre amis','Événement familial','Sport','Temps personnel','Vacances','Repos','Sommeil','Autre'];
const FLEX = ['Fixe','Peu flexible','Flexible'];
const RECUR = {none:'Ponctuel',daily:'Chaque jour',weekly:'Chaque semaine',biweekly:'Une semaine sur deux'};
const RYTHMES = {
  doux:{label:'Révisions douces',charge:.65,marge:.25},
  equilibre:{label:'Révisions équilibrées',charge:.85,marge:.2},
  intensif:{label:'Révisions intensives',charge:1,marge:.12},
  imminent:{label:'Examens imminents',charge:1,marge:.1},
  recup:{label:'Mode récupération',charge:.4,marge:.3}
};
const PRIOS = {1:'Haute',2:'Moyenne',3:'Basse'};
const EMOTIONS = [['Heureuse','😊'],['Motivée','🔥'],['Sereine','🌿'],['Fière','🌟'],['Confiante','💪'],['Fatiguée','😴'],['Stressée','😣'],['Anxieuse','😟'],['Débordée','🌊'],['Frustrée','😤'],['Triste','😢'],['Démotivée','🌧️']];
const MESSAGES = ['Un petit pas aujourd’hui compte vraiment.','Tu n’as pas besoin d’être parfaite pour avancer.','Une notion à la fois, une fleur à la fois.','Le repos fait aussi partie du travail.','Ce que tu revois aujourd’hui t’accompagnera le jour J.','Commencer par dix minutes, c’est déjà commencer.','Ton rythme est valable.','Essayer de te souvenir, même avec des erreurs, fait travailler ta mémoire.','Tu as le droit d’ajuster ton plan.','Sois aussi douce avec toi qu’avec une amie.','Chaque question comprise est une victoire.','La régularité se construit, elle n’exige pas la perfection.','Célèbre l’effort, pas seulement le résultat.','Aujourd’hui, choisis l’essentiel.'];

const pad = n => String(n).padStart(2,'0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,8);
const clamp = (v,a,b) => Math.min(b,Math.max(a,v));
const sum = (a,f=x=>x) => a.reduce((s,x)=>s+(+f(x)||0),0);

function parisParts(d=new Date()){
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));
  return {date:`${p.year}-${p.month}-${p.day}`, min:(+p.hour%24)*60 + +p.minute};
}
const today = () => parisParts().date;
const nowMin = () => parisParts().min;
const toUTC = s => { const [y,m,d]=s.split('-').map(Number); return new Date(Date.UTC(y,m-1,d)); };
const iso = d => d.toISOString().slice(0,10);
const addDays = (s,n) => { const d=toUTC(s); d.setUTCDate(d.getUTCDate()+n); return iso(d); };
const diffDays = (a,b) => Math.round((toUTC(b)-toUTC(a))/864e5);
const dow = s => toUTC(s).getUTCDay();               // 0 = dimanche
const weekStart = s => addDays(s,-((dow(s)+6)%7));   // lundi
const JOURS = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
const fmtDate = (s,opt={weekday:'long',day:'numeric',month:'long'}) => s ? new Intl.DateTimeFormat('fr-FR',{timeZone:'UTC',...opt}).format(toUTC(s)) : '';
const fmtShort = s => fmtDate(s,{day:'numeric',month:'short'});
const toMin = t => { if(!t) return 0; const [h,m]=t.split(':').map(Number); return h*60+(m||0); };
const toHM = m => `${pad(Math.floor(m/60)%24)}:${pad(Math.round(m)%60)}`;
const dur = m => { m=Math.round(m||0); if(m<60) return `${m} min`; const h=Math.floor(m/60), r=m%60; return r?`${h} h ${pad(r)}`:`${h} h`; };

function defaultState(){
  return {
    schema:SCHEMA, updatedAt:null,
    settings:{ appName:'My Study Diary', prenom:'', onboarded:false, objectifs:'', contraintes:'',
      wake:'07:30', sleep:'23:00', windows:[{start:'09:00',end:'12:30'},{start:'14:00',end:'19:00'}],
      weekendWindows:[{start:'10:00',end:'12:30'},{start:'14:30',end:'18:00'}],
      maxPerDay:240, restDays:[], lightDay:null, blockMax:50, breakMin:10, rhythm:'equilibre', intervals:[1,3,7,14,30],
      methods:['Active recall','Flashcards','Exercices','QCM'], rewards:true, bufferDays:3, workDayFactor:.5 },
    subjects:[], chapters:[], notions:[], devoirs:[], events:[], tasks:[], sessions:[], moods:{}, journal:[], bilans:{},
    adjust:{}, essentials:{}, timer:null, planInfo:null, celebrated:[], sync:{lastCloud:null}
  };
}
/* Migrations : on complète sans jamais effacer ce qui existe. */
function migrate(raw){
  if(!raw || typeof raw!=='object') return defaultState();
  if((raw.schema||1) > SCHEMA) throw new Error('Ces données viennent d’une version plus récente de l’application.');
  const d = defaultState();
  const s = {...d, ...raw, settings:{...d.settings, ...(raw.settings||{})}, sync:{...d.sync,...(raw.sync||{})}};
  for(const k of ['subjects','chapters','notions','devoirs','events','tasks','sessions','journal','celebrated']) if(!Array.isArray(s[k])) s[k]=[];
  for(const k of ['moods','bilans','adjust','essentials']) if(!s[k]||typeof s[k]!=='object') s[k]={};
  s.schema = SCHEMA;
  return s;
}
function validateBackup(o){
  if(!o || typeof o!=='object' || !Array.isArray(o.subjects) || !Array.isArray(o.tasks) || !o.settings) throw new Error('Ce fichier n’est pas une sauvegarde de l’application.');
  return migrate(o);
}
const subjectOf = (s,id) => s.subjects.find(x=>x.id===id);
const notionOf = (s,id) => s.notions.find(x=>x.id===id);

/* ===== PLANIFICATEUR + RÉPÉTITION ESPACÉE (fonctions pures) ===== */
function occursOn(ev,date){
  if((ev.except||[]).includes(date)) return false;
  if(date<ev.date) return false;
  if(ev.recur==='none'||!ev.recur) return ev.endDate ? date<=ev.endDate : date===ev.date;
  if(ev.until && date>ev.until) return false;
  const n = diffDays(ev.date,date);
  if(ev.recur==='daily') return true;
  if(ev.recur==='weekly') return n%7===0;
  if(ev.recur==='biweekly') return n%14===0;
  return false;
}
function eventsOn(s,date){
  const out=[];
  for(const e of s.events){
    if(occursOn(e,date)) out.push({...e, occ:date, s:e.allDay?0:toMin(e.start), e:e.allDay?1440:(toMin(e.end)>toMin(e.start)?toMin(e.end):1440)});
    // événement qui passe minuit : la fin tombe le lendemain
    const prev=addDays(date,-1);
    if(!e.allDay && toMin(e.end)<toMin(e.start) && toMin(e.end)>0 && occursOn(e,prev)) out.push({...e, occ:prev, s:0, e:toMin(e.end), suite:true});
  }
  return out.sort((a,b)=>a.s-b.s);
}
function subtract(intervals,busy){
  let res=intervals.map(i=>[...i]);
  for(const [bs,be] of busy){
    const next=[];
    for(const [a,b] of res){
      if(be<=a||bs>=b){ next.push([a,b]); continue; }
      if(bs>a) next.push([a,bs]);
      if(be<b) next.push([be,b]);
    }
    res=next;
  }
  return res;
}
function baseWindows(s,date){
  const st=s.settings, we=[0,6].includes(dow(date));
  const w=(we?st.weekendWindows:st.windows)||[];
  const wake=toMin(st.wake), sl=toMin(st.sleep)>wake?toMin(st.sleep):1440;
  return w.map(x=>[Math.max(toMin(x.start),wake),Math.min(toMin(x.end),sl)]).filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
}
const taskBusy = t => t.start ? [toMin(t.start), toMin(t.start)+(+t.minutes||0)] : null;
/* Créneaux libres d'un jour : plages de travail − événements − tâches déjà posées */
function freeSlots(s,date,tasks,from=0){
  const busy=eventsOn(s,date).map(e=>[e.s-5,e.e+5]);
  for(const t of tasks) if(t.date===date && t.status!=='reportée'){ const b=taskBusy(t); if(b) busy.push([b[0],b[1]+(s.settings.breakMin||0)]); }
  if(from) busy.push([0,from]);
  return subtract(baseWindows(s,date),busy).filter(([a,b])=>b-a>=10);
}
/* Minutes de révision visées pour un jour (plafond réaliste) */
function dayCapacity(s,date,rhythm=s.settings.rhythm){
  const st=s.settings, R=RYTHMES[rhythm]||RYTHMES.equilibre;
  if((st.restDays||[]).includes(dow(date))) return 0;
  const evs=eventsOn(s,date);
  if(evs.some(e=>(e.type==='Vacances'||e.type==='Repos') && e.allDay)) return 0;
  const free=sum(subtract(baseWindows(s,date),evs.map(e=>[e.s-5,e.e+5])).filter(([a,b])=>b-a>=15),([a,b])=>b-a);
  let cap=Math.min(st.maxPerDay*R.charge, free*(1-R.marge));
  const work=sum(evs.filter(e=>e.type==='Travail salarié'),e=>e.e-e.s);
  if(work>=240) cap=Math.min(cap, st.maxPerDay*R.charge*st.workDayFactor);
  if(st.lightDay!==null && st.lightDay!=='' && dow(date)===+st.lightDay) cap*=.6;
  if(s.adjust[date]) cap*=s.adjust[date].factor;
  return Math.max(0, Math.floor(cap/5)*5);
}
function horizonOf(s,from){
  const dates=s.subjects.map(x=>x.examDate).filter(d=>d&&d>=from).sort();
  const allDated=s.subjects.length && s.subjects.every(x=>x.examDate);
  const last=dates[dates.length-1];
  let h=allDated&&last ? last : [last||'',HORIZON_PROVISOIRE].sort().pop();
  if(h<from) h=addDays(from,28);
  return {date:h, provisoire:!(allDated&&last)};
}
const STATUT_FACTEUR = {'Non commencé':1,'À découvrir':1,'En cours d’apprentissage':.75,'Compris mais non mémorisé':.4,'À consolider':.35,'À revoir':.45,'Maîtrisé':0};
function remainingMin(n){
  if(kindOf(n)==='AF') return n.status==='Maîtrisé' ? 0 : Math.max(0,Math.ceil((+n.minutes||60)*(1-clamp(n.progress||0,0,100)/100)/5)*5);
  const f=STATUT_FACTEUR[n.status]??1; if(!f) return 0;
  const diff=1+((+n.difficulty||3)-3)*.12;
  const comp=1+(2.5-(n.understanding??2.5))*.06;
  return Math.max(0, Math.round((+n.minutes||45)*f*diff*comp*(1-clamp(n.progress||0,0,100)/100)/5)*5);
}
function priorityScore(s,n,date){
  const sub=subjectOf(s,n.subjectId)||{};
  const days=sub.examDate?Math.max(1,diffDays(date,sub.examDate)):60;
  const mastery=((n.understanding||0)+(n.memory||0))/10;
  return (+sub.coef||1)*(1+(+n.importance||3)/2)*(1+(+n.difficulty||3)/8)*(1+(+sub.importance||3)/10)*(1.2-mastery)*(1+10/(days+5));
}
/* Intervalle de répétition ajusté : maîtrise + proximité de l'examen */
function nextInterval(s,n,examDate,date){
  const iv=s.settings.intervals.length?s.settings.intervals:[1,3,7,14,30];
  const step=clamp(n.step||0,0,iv.length-1);
  let d=step? iv[step]-iv[step-1] : iv[0];
  const u=n.understanding||3, m=n.memory||3; // 0 = non renseigné : neutre
  if(n.status==='Maîtrisé') d*=1.8; else if(u>=4&&m>=4) d*=1.3; else if(u<=2||m<=2) d*=.65;
  d=Math.max(1,Math.round(d));
  if(examDate){ const left=diffDays(date,examDate); if(left>1 && d>=left) d=Math.max(1,Math.floor(left/2)); }
  return d;
}
/* Après un travail évalué sur une notion */
function applyReview(s,n,{date,understanding,needReview}){
  if(kindOf(n)==='AF') return n;
  const exam=subjectOf(s,n.subjectId)?.examDate;
  if(understanding) { n.understanding=+understanding; }
  const weak=needReview || (understanding && +understanding<=2);
  const first=!n.reviewCount;
  n.reviewCount=(n.reviewCount||0)+1; n.lastReview=date;
  if(weak){ n.step=0; n.memory=Math.max(1,(n.memory||3)-1); if(n.status==='Maîtrisé') n.status='À revoir'; n.nextReview=addDays(date,1); return n; }
  n.step=first?0:(n.step||0)+1;
  if(understanding>=4) n.memory=Math.min(5,(n.memory||2)+1);
  n.nextReview=addDays(date,nextInterval(s,n,exam,date));
  return n;
}
const LEARN = ['Non commencé','À découvrir','En cours d’apprentissage'];
function examMethod(sub){
  return {'QCM':'QCM','Rédaction':'Restitution de mémoire','Analyse de documents':'Analyse de documents','Exercices':'Exercices','Oral':'Révision orale'}[(sub?.examTypes||[])[0]]||'Exercices';
}
function methodFor(s,n,part){
  const sub=subjectOf(s,n.subjectId), cat=kindOf(n);
  // TD : comprendre puis refaire seule ; TP : revoir la démarche puis savoir l'expliquer
  if(cat==='AF') return 'Faire en autonomie';
  if(cat!=='CM'){
    const [a,b]=cat==='TD'?['Comprendre la correction','Refaire le TD']:['Revoir le TP','Expliquer le TP'];
    if(LEARN.includes(n.status)||n.status==='Compris mais non mémorisé') return part%2?b:a;
    return n.status==='À revoir'&&part%2===0?a:b;
  }
  if(LEARN.includes(n.status)){
    if(part===0 && n.status!=='En cours d’apprentissage' && !(n.progress>0)) return 'Lecture et compréhension';
    return ['Active recall','Fiche',examMethod(sub),'Restitution de mémoire'][part%4];
  }
  const pref=s.settings.methods.length?s.settings.methods:['Active recall'];
  if(n.status==='À consolider') return part%2?pref[part%pref.length]:examMethod(sub);
  return part%2?examMethod(sub):'Active recall';
}
const VERBE = {'Lecture et compréhension':'Comprendre','Fiche':'Faire une fiche sur','Active recall':'Retrouver sans le cours','Flashcards':'Flashcards sur','Exercices':'S’exercer sur','QCM':'QCM sur','Annales':'Annale sur','Analyse de documents':'Analyser des documents sur','Restitution de mémoire':'Restituer de mémoire','Révision orale':'Expliquer à voix haute','Révision rapide':'Revoir rapidement','Comprendre la correction':'Reprendre et comprendre','Refaire le TD':'Refaire sans la correction','Revoir le TP':'Revoir la démarche et les résultats','Expliquer le TP':'Expliquer de mémoire','Faire en autonomie':'À faire'};

/* Une tâche passée non faite reste comptée comme « prévue » dans les statistiques */
const wasPlanned=t=>t.status!=='reportée'||!!t.missed;
/* ----- travaux à rendre ----- */
const devoirOf=(s,id)=>(s.devoirs||[]).find(x=>x.id===id);
/* Part accomplie : la plus haute entre le pourcentage noté et les étapes cochées */
function devoirPct(d){
  if(d.status==='Rendu') return 100;
  const st=d.steps||[], par=st.length?st.filter(x=>x.done).length/st.length*100:0;
  return Math.round(clamp(Math.max(+d.progress||0,par),0,100));
}
/* Minutes restantes ; un travail « à relire » ne garde qu'une courte relecture */
function devoirRemaining(d){
  if(d.status==='Rendu') return 0;
  const est=+d.minutes||0, r=Math.ceil(est*(1-devoirPct(d)/100)/5)*5;
  if(d.status==='À relire') return Math.min(Math.max(r,15),30);
  return r;
}
/* Génère les tâches automatiques entre from et to. Ne modifie pas s. */
function generatePlan(s,opts={}){
  const from=opts.from||today(), hz=horizonOf(s,from);
  const to=opts.to&&opts.to<hz.date?opts.to:hz.date;
  const rhythm=opts.rhythm||s.settings.rhythm;
  const only=opts.subjectId||null;
  const startMin=opts.nowMin??(from===today()?nowMin()+10:0);
  const replaceable=t=>t.auto&&!t.locked&&t.status==='à faire'&&t.date>=from&&t.date<=to&&(!only||t.subjectId===only)
     && !(s.timer&&s.timer.taskId===t.id);
  const removed=s.tasks.filter(replaceable);
  const kept=s.tasks.filter(t=>!replaceable(t)).map(t=>({...t}));
  // tâches automatiques passées non faites : conservées dans l'historique
  for(const t of kept) if(t.auto&&!t.locked&&t.status==='à faire'&&t.date<from&&t.date<today()){ t.status='reportée'; t.missed=true; }
    else if(t.auto&&!t.locked&&t.status==='à faire'&&t.date<from) t.locked=true;

  const subs=s.subjects.filter(x=>(!only||x.id===only)&&(!x.examDate||x.examDate>from));
  const deadline=x=>x.examDate?addDays(x.examDate,-1):hz.date;
  // unités d'apprentissage : notions, ou chapitres chiffrés sans notion
  const units=[];
  for(const n of s.notions){
    const sub=subs.find(x=>x.id===n.subjectId); if(!sub) continue;
    let rem=remainingMin(n);
    rem-=sum(kept.filter(t=>t.notionId===n.id&&t.kind==='learn'&&t.status==='à faire'&&t.date>=from),t=>t.minutes);
    units.push({n,sub,rem:Math.max(0,rem),total:rem,part:0,id:n.id,title:n.title});
  }
  for(const c of s.chapters){
    const sub=subs.find(x=>x.id===c.subjectId); if(!sub||!(+c.minutes>0)||c.done) continue;
    if(s.notions.some(n=>n.chapterId===c.id)||s.chapters.some(k=>k.parentId===c.id)) continue;
    const n={id:null,subjectId:sub.id,title:c.title,minutes:+c.minutes,status:'Non commencé',difficulty:3,importance:3};
    const rem=Math.max(0,+c.minutes-sum(kept.filter(t=>t.chapterId===c.id&&['faite','partielle','à faire'].includes(t.status)),t=>t.status==='partielle'?t.minutes*(t.pct||50)/100:t.minutes));
    units.push({n,sub,rem,total:rem,part:0,id:null,chapterId:c.id,title:c.title});
  }
  for(const u of units) u.score=priorityScore(s,u.n,from);
  const needTotal=sum(units,u=>u.rem);
  // travaux à rendre : l'échéance la plus proche passe en premier
  const works=(s.devoirs||[]).filter(w=>w.status!=='Rendu'&&w.due>=from&&(!only||w.subjectId===only)).map(w=>{
    const dueMin=w.dueTime?toMin(w.dueTime):null;
    // on vise la veille de l'échéance pour garder une marge
    const target=addDays(w.due,-1)>=from?addDays(w.due,-1):w.due;
    const planned=sum(kept.filter(t=>t.devoirId===w.id&&t.status==='à faire'&&t.date>=from&&t.date<=w.due),t=>t.minutes);
    const need=devoirRemaining(w);
    return {w,dueMin,target,need,rem:Math.max(0,need-planned),part:0};
  }).sort((a,b)=>a.w.due.localeCompare(b.w.due)||(+b.w.importance||3)-(+a.w.importance||3));
  const worksNeed=sum(works,x=>x.need);

  // rappels à venir
  const reviews=[];
  /* On ne programme qu'un rappel à la fois : le suivant part de la date réellement placée */
  const addChain=(n,sub,first,step,title,chapterId,k=0)=>{
    const d=first<from?from:first;
    if(k<6&&d<=to&&d<=deadline(sub)) reviews.push({date:d,n,sub,step,title,chapterId,k});
  };
  for(const u of units) if(u.n.id && u.n.nextReview && kindOf(u.n)!=='AF') addChain(u.n,u.sub,u.n.nextReview,u.n.step||0,u.title);

  const out=[], days=[];
  for(let d=from; d<=to; d=addDays(d,1)) days.push(d);
  const caps=days.map(d=>dayCapacity(s,d,rhythm));
  // jours disponibles jusqu'à l'échéance d'apprentissage de chaque UE
  const buffer=+s.settings.bufferDays||0;
  const learnEnd=sub=>{ const e=addDays(deadline(sub),-buffer); return e>from?e:deadline(sub); };
  const lastAnnale={};
  let reviewsMissed=0, available=0;

  days.forEach((date,i)=>{
    const here=kept.filter(t=>t.date===date&&t.status!=='reportée');
    let left=Math.max(0,caps[i]-sum(here,t=>t.minutes));
    available+=left;
    let slots=freeSlots(s,date,kept,date===from?startMin:0);
    const today_=[];
    const place=(minutes,min=10,maxEnd=1440)=>{
      for(const sl of slots){
        const room=Math.min(sl[1],maxEnd)-sl[0]; if(room<Math.min(min,minutes)) continue;
        const m=Math.floor(Math.min(minutes,room)/5)*5; if(m<min && m<minutes) continue;
        const start=sl[0]; sl[0]+=m+(+s.settings.breakMin||0);
        return {start:toHM(start),minutes:m};
      }
      return null;
    };
    const push=(o,slot)=>{ const t={id:uid()+out.length,date,auto:true,locked:false,status:'à faire',actual:0,start:slot.start,minutes:slot.minutes,...o}; out.push(t); today_.push(t); left-=slot.minutes; };

    // 0. travaux à rendre, répartis jusqu'à la veille de l'échéance (le jour même seulement en dernier recours)
    let workUsed=0;
    for(const x of works){
      const w=x.w;
      if(x.rem<=0||date>w.due||(w.startDate&&date<w.startDate&&w.startDate<=x.target)) continue;
      let n=0; for(let k=i;k<days.length&&days[k]<=x.target;k++) if(caps[k]>0) n++;
      // échéance au-delà de la période régénérée : on compte aussi les jours suivants
      for(let k=addDays(days[days.length-1],1);k<=x.target;k=addDays(k,1)) if(dayCapacity(s,k,rhythm)>0) n++;
      const urgent=n<=2;
      let quota=urgent?Math.ceil(x.rem/Math.max(1,n)):Math.min(x.rem,Math.max(25,Math.ceil(x.rem/n/5)*5));
      const ceiling=urgent?caps[i]:caps[i]*.6;
      let guardW=0;
      while(quota>0&&x.rem>0&&left>=10&&guardW++<8){
        const room=Math.min(left,urgent?left:Math.max(0,ceiling-workUsed));
        let want=Math.floor(Math.min(s.settings.blockMax,Math.max(quota,15),Math.max(x.rem,10),room)/5)*5;
        // pas de miette : le dernier petit reste est ajouté à ce bloc
        if(x.rem-want<15&&x.rem<=Math.min(s.settings.blockMax+10,room)) want=Math.ceil(Math.max(x.rem,10)/5)*5;
        if(want<10) break;
        const slot=place(want,Math.min(15,want),date===w.due&&x.dueMin!=null?x.dueMin:1440);
        if(!slot) break;
        const step=(w.steps||[]).filter(z=>!z.done)[x.part];
        const label=w.status==='À relire'?'Relire et rendre':step?step.text:'Avancer';
        push({title:`${label} · ${w.title}`,subjectId:w.subjectId||'',notionId:null,devoirId:w.id,method:'Travail à rendre',priority:urgent||(+w.importance>=4)?1:2,kind:'devoir'},slot);
        x.rem=Math.max(0,x.rem-slot.minutes); quota-=slot.minutes; workUsed+=slot.minutes; x.part++;
      }
    }
    // 1. rappels espacés (au plus 40 % de la journée, 70 % en mode imminent)
    let revBudget=caps[i]*(rhythm==='imminent'?.7:.4);
    const due=reviews.filter(r=>r.date===date&&!(r.n.id&&kept.some(t=>t.date===date&&t.notionId===r.n.id&&t.kind==='review'&&t.status!=='reportée'))).sort((a,b)=>priorityScore(s,b.n,date)-priorityScore(s,a.n,date));
    for(const r of due){
      const m=kindOf(r.n)==='TD'?clamp(Math.round((+r.n.minutes||60)*.5/5)*5,20,45):clamp(Math.round((+r.n.minutes||45)*.3/5)*5,10,30);
      const slot=(left>=m&&revBudget>=m)?place(m):null;
      if(!slot){ const nd=addDays(date,1); if(nd<=to&&nd<=deadline(r.sub)) r.date=nd; else reviewsMissed++; continue; }
      const cat=kindOf(r.n);
      const method=cat==='TD'?'Refaire le TD':cat==='TP'?'Expliquer le TP':['Active recall','Flashcards','QCM',examMethod(r.sub),'Révision rapide'][(r.step)%5];
      const lab=s.settings.intervals[clamp(r.step,0,s.settings.intervals.length-1)];
      push({title:`Rappel J+${lab} · ${withKind(kindOf(r.n),r.title)}`,subjectId:r.sub.id,notionId:r.n.id||null,chapterId:r.chapterId||null,method,priority:2,kind:'review'},slot);
      revBudget-=slot.minutes;
      const ns=Math.min(r.step+1,s.settings.intervals.length-1);
      addChain(r.n,r.sub,addDays(date,nextInterval(s,{...r.n,step:ns},r.sub.examDate,date)),ns,r.title,r.chapterId,r.k+1);
    }
    // 2. entraînement type examen dans les 21 derniers jours (1 fois par semaine et par UE)
    for(const sub of subs){
      if(!sub.examDate) continue;
      const dd=diffDays(date,sub.examDate);
      if(dd<1||dd>21||(lastAnnale[sub.id]&&diffDays(lastAnnale[sub.id],date)<6)||left<45) continue;
      if(!s.notions.some(n=>n.subjectId===sub.id&&kindOf(n)!=='AF')) continue;
      const slot=place(45,30); if(!slot) continue;
      push({title:`Entraînement type examen · ${sub.name}`,subjectId:sub.id,notionId:null,method:'Annales',priority:1,kind:'annale'},slot);
      lastAnnale[sub.id]=date;
    }
    // 3. apprentissage, en alternant les matières
    const perSub={};
    let guard=0;
    while(left>=15 && guard++<20){
      let best=null,bestW=0;
      for(const sub of subs){
        if(date>deadline(sub)) continue;
        const pool=units.filter(u=>u.sub.id===sub.id&&u.rem>0); if(!pool.length) continue;
        let daysLeft=0; const end=learnEnd(sub);
        for(let j=i;j<days.length&&days[j]<=end;j++) if(caps[j]>0) daysLeft++;
        const need=sum(pool,u=>u.rem);
        const w=need/Math.max(1,daysLeft) * (.5+(+sub.coef||1)/2) * (1+((+sub.difficulty||3)-(+sub.level||3))*.08) * (1+((+sub.importance||3)-3)*.1)
                / (1+2.5*(perSub[sub.id]||0));
        if(w>bestW){bestW=w;best=sub;}
      }
      if(!best) break;
      // la catégorie (CM, TD, TP) la moins avancée passe d'abord : les TD et TP ne sont pas repoussés à la fin
      const share=c=>{ const l=units.filter(u=>u.sub.id===best.id&&kindOf(u.n)===c), t=sum(l,u=>u.total); return t?1-sum(l,u=>u.rem)/t:1; };
      const shares={CM:share('CM'),TD:share('TD'),TP:share('TP'),AF:share('AF')};
      const pool=units.filter(u=>u.sub.id===best.id&&u.rem>0).sort((a,b)=>shares[kindOf(a.n)]-shares[kindOf(b.n)]||(b.part>0)-(a.part>0)||b.score-a.score);
      const u=pool[0];
      const want=Math.min(u.rem<=s.settings.blockMax+10?u.rem:s.settings.blockMax, left, Math.max(u.rem,15));
      const slot=place(Math.max(10,want),Math.min(15,want));
      if(!slot) break;
      const method=methodFor(s,u.n,u.part);
      push({title:`${VERBE[method]} : ${kindOf(u.n)==='AF'?u.title:withKind(kindOf(u.n),u.title)}`,subjectId:best.id,notionId:u.id,chapterId:u.chapterId||null,method,priority:u.score>9||(+u.n.importance>=4)?1:(+u.n.importance<=2?3:2),kind:'learn'},slot);
      u.rem=Math.max(0,u.rem-slot.minutes); u.part++; perSub[best.id]=(perSub[best.id]||0)+1;
      if(u.rem<10){ u.rem=0; if(kindOf(u.n)!=='AF') addChain({...u.n,step:0,status:'À consolider'},u.sub,addDays(date,s.settings.intervals[0]||1),0,u.title,u.chapterId); }
    }
  });

  const unplaced=units.filter(u=>u.rem>0).sort((a,b)=>b.score-a.score);
  const bySub=s.subjects.filter(x=>!only||x.id===only).map(sub=>{
    const us=units.filter(u=>u.sub.id===sub.id);
    const notionsMin=sum(us,u=>Math.max(0,u.total));
    const declared=(+sub.estHours||0)*60;
    return {id:sub.id,name:sub.name,need:notionsMin,declared,
      planned:sum(out.filter(t=>t.subjectId===sub.id),t=>t.minutes),
      missing:sum(unplaced.filter(u=>u.sub.id===sub.id),u=>u.rem),
      empty:!us.length, past:!!(sub.examDate&&sub.examDate<=from)};
  });
  const missing=sum(unplaced,u=>u.rem);
  const nWeeks=Math.max(1,days.length/7), activeDays=caps.filter(c=>c>0).length;
  const planned=sum(out,t=>t.minutes);
  const warnings=[];
  if(!s.subjects.length&&!works.length) warnings.push('Ajoute au moins une matière puis des notions pour générer un planning.');
  for(const x of works) if(x.rem>0&&x.w.due<=to) warnings.push(`Travail à rendre « ${x.w.title} » (${fmtShort(x.w.due)}) : ${dur(x.rem)} ne trouvent pas de place avant l’échéance. Libère un créneau, ajuste la durée ou vois si un délai est possible.`);
  for(const w of (s.devoirs||[])) if(w.status!=='Rendu'&&w.due<from&&w.due<today()&&(!only||w.subjectId===only)) warnings.push(`Travail à rendre « ${w.title} » : la date du ${fmtShort(w.due)} est passée. Marque-le comme rendu ou mets la nouvelle date.`);
  if(missing>0) warnings.push(`Le temps disponible ne suffit pas : environ ${dur(missing)} d’apprentissage ne sont pas placées. Elles correspondent aux notions les moins prioritaires. Tes journées n’ont pas été surchargées.`);
  if(reviewsMissed) warnings.push(`${reviewsMissed} rappel(s) espacé(s) n’ont pas trouvé de place.`);
  for(const b of bySub){
    if(b.empty&&!b.past) warnings.push(`${b.name} : aucune notion ni chapitre chiffré à planifier${b.declared?` (tu as estimé ${dur(b.declared)}, ajoute le détail)`:''}.`);
    else if(b.declared>b.need*1.5&&b.need>0) warnings.push(`${b.name} : le détail saisi (${dur(b.need)}) est bien inférieur à ton estimation globale (${dur(b.declared)}). Des notions manquent peut-être.`);
  }
  const undated=s.subjects.filter(x=>!x.examDate);
  if(undated.length) warnings.push(`Date d’examen non renseignée : ${undated.map(x=>x.name).join(', ')}.`);
  const info={at:new Date().toISOString(),from,to,horizon:hz,rhythm,need:needTotal,worksNeed,available,planned,missing,
    perWeek:Math.round(planned/nWeeks),perDay:activeDays?Math.round(planned/activeDays):0,
    bySub,warnings,priorities:unplaced.slice(0,12).map(u=>({title:u.title,sub:u.sub.name,min:u.rem})),
    keepFirst:units.filter(u=>u.total>0).sort((a,b)=>b.score-a.score).slice(0,8).map(u=>({title:u.title,sub:u.sub.name,min:u.total}))};
  return {tasks:[...kept,...out], added:out, removed, info};
}
/* Premier créneau libre pour reporter une tâche (jamais sur un événement) */
function findSlot(s,task,fromDate,minNow){
  const others=s.tasks.filter(t=>t.id!==task.id);
  const exam=subjectOf(s,task.subjectId)?.examDate;
  for(let i=0;i<60;i++){
    const d=addDays(fromDate,i);
    if(exam&&d>=exam&&exam>fromDate) break;
    const work=devoirOf(s,task.devoirId);
    if(work&&d>work.due&&work.due>=fromDate) break;
    const cap=dayCapacity(s,d), used=sum(others.filter(t=>t.date===d&&t.status!=='reportée'),t=>t.minutes);
    if(cap-used < +task.minutes) continue;
    const sl=freeSlots(s,d,others,(i===0&&d===today())?(minNow??nowMin()+10):0).find(([a,b])=>b-a>=+task.minutes&&!(work&&d===work.due&&work.dueTime&&a+ +task.minutes>toMin(work.dueTime)));
    if(sl) return {date:d,start:toHM(sl[0])};
  }
  return null;
}
function conflictsOf(s,tasks=s.tasks,from=today()){
  return tasks.filter(t=>t.status==='à faire'&&t.date>=from&&t.start&&eventsOn(s,t.date).some(e=>{const a=toMin(t.start),b=a+ +t.minutes;return a<e.e&&b>e.s;}));
}

/* ===== ASSISTANT PAR RÈGLES (aucune IA, aucune donnée envoyée) ===== */
const MOIS = ['janvier','fevrier','mars','avril','mai','juin','juillet','aout','septembre','octobre','novembre','decembre'];
const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,' ');
const NOMBRES = {un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,six:6,sept:7,huit:8,neuf:9,dix:10};
function parseDateFr(t,ref){
  if(/apres[- ]demain/.test(t)) return addDays(ref,2);
  if(/\bdemain\b/.test(t)) return addDays(ref,1);
  if(/aujourd hui|ce soir|ce matin|cet apres/.test(t)) return ref;
  let m=t.match(new RegExp(`\\b(\\d{1,2})(?:er)?\\s+(${MOIS.join('|')})(?:\\s+(\\d{4}))?`));
  const build=(day,mo,y)=>{ let year=y?+y:+ref.slice(0,4); let d=`${year}-${pad(mo)}-${pad(day)}`; if(!y&&d<ref) d=`${year+1}-${pad(mo)}-${pad(day)}`; return iso(toUTC(d))===d?d:null; };
  if(m) return build(+m[1],MOIS.indexOf(m[2])+1,m[3]);
  m=t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
  if(m) return build(+m[1],+m[2],m[3]);
  const j=JOURS.findIndex(x=>new RegExp(`\\b${x}\\b`).test(t));
  if(j>=0){ let n=(j-dow(ref)+7)%7; if(n===0) n=7; return addDays(ref,n); }
  return null;
}
function parseTimes(t){
  const H='(\\d{1,2})\\s*(?:h|heures?|:)\\s*(\\d{2})?';
  const hm=(h,m)=>(+h<24&&+(m||0)<60)?`${pad(+h)}:${pad(+(m||0))}`:null;
  let m=t.match(new RegExp(`(?:de\\s+)?(\\d{1,2})\\s*(?:h|heures?|:)?\\s*(\\d{2})?\\s*(?:a|-|jusqu a)\\s*${H}`));
  if(m) return {start:hm(m[1],m[2]),end:hm(m[3],m[4])};
  m=t.match(new RegExp(`\\ba\\s+${H}`));
  if(m){ const s=hm(m[1],m[2]); return {start:s,end:s?toHM(Math.min(1439,toMin(s)+60)):null,endGuessed:true}; }
  return null;
}
const MOTS_VIDES = new Set('le la les un une des de du d l sur chapitre chapitres notion notions cours pas compris comprends comprendre je n ai j mon ma mes en et partie concernant'.split(' '));
const words = t => norm(t).split(/[^a-z0-9]+/).filter(w=>w.length>2&&!MOTS_VIDES.has(w));
function matchScore(query,title){
  const q=words(query), w=words(title); if(!w.length) return 0;
  const hit=w.filter(x=>q.some(y=>y===x||(x.length>4&&y.slice(0,5)===x.slice(0,5)))).length;
  return hit/w.length + hit*.1;
}
function findSubject(s,t){
  let best=null,sc=0;
  for(const sub of s.subjects){ const n=norm(sub.name); const v=norm(t).includes(n)?2:matchScore(t,sub.name); if(v>sc){sc=v;best=sub;} }
  return sc>=.5?best:null;
}
/* Retourne une liste de propositions à valider. */
function parseMessage(s,text,ref=today()){
  const out=[];
  for(const sentence of String(text).split(/(?<=[.!?;])\s+|\n+/).map(x=>x.trim()).filter(Boolean)){
    const t=norm(sentence), date=parseDateFr(t,ref), times=parseTimes(t), sub=findSubject(s,sentence);
    if(/\bexam|partiel|epreuve/.test(t) && /deplace|reporte|avance|aura lieu|est le|prevu|fixe/.test(t)){
      if(date) out.push({kind:'exam',date,subjectId:sub?.id||'',source:sentence}); else out.push({kind:'unknown',source:sentence,why:'Je n’ai pas trouvé la nouvelle date.'});
      continue;
    }
    if(/\ba rendre\b|\brendre\b|compte[- ]?rendu|\bdevoirs?\b|\bdm\b|\brapport\b/.test(t)&&!/fatiguee?|epuisee?|pas compris/.test(t)){
      const type=/compte[- ]?rendu/.test(t)?(/\btd\b/.test(t)?'Compte rendu de TD':'Compte rendu de TP'):/devoir|\bdm\b/.test(t)?'Devoir maison':/rapport/.test(t)?'Rapport':/expose|presentation/.test(t)?'Exposé / présentation':/article/.test(t)?'Analyse d’article':/dossier|projet/.test(t)?'Dossier / projet':'Autre';
      out.push({kind:'devoir',type,title:type+(sub?' · '+sub.name:''),date:date||'',time:times?(times.start||''):'',subjectId:sub?.id||'',source:sentence}); continue;
    }
    if(/fatiguee?|epuisee?|creve|pas d energie|pas la force/.test(t)){ out.push({kind:'light',date:date||ref,factor:.5,source:sentence}); continue; }
    if(/pas compris|rien compris|comprends pas|du mal (avec|sur|a comprendre)/.test(t)){
      const c=[...s.notions.map(n=>({id:n.id,type:'notion',title:n.title,v:matchScore(sentence,n.title)})),
               ...s.chapters.map(n=>({id:n.id,type:'chapter',title:n.title,v:matchScore(sentence,n.title)}))].filter(x=>x.v>=.45).sort((a,b)=>b.v-a.v).slice(0,6);
      const topic=(sentence.match(/(?:chapitre|notion|partie|cours)\s+(?:sur\s+)?(.+?)[.!?]*$/i)||sentence.match(/(?:compris|sur|avec)\s+(.+?)[.!?]*$/i)||[])[1]||sentence;
      out.push({kind:'weak',candidates:c,target:c[0]?`${c[0].type}:${c[0].id}`:'new',topic,subjectId:sub?.id||'',source:sentence}); continue;
    }
    let m=t.match(/(\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\s+(?:(?:nouveaux?|nouvelles?|autres?)\s+)?(chapitres?|notions?)/);
    if(m){ const count=clamp(NOMBRES[m[1]]||+m[1],1,30); out.push({kind:'items',count,what:m[2].startsWith('chap')?'chapter':'notion',subjectId:sub?.id||'',source:sentence}); continue; }
    // « 4 TD en bioinformatique » : sans date ni horaire, ce sont des éléments à réviser, pas un événement
    const tdp=!date&&!times&&t.match(/(\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\s+(?:(?:nouveaux?|autres?)\s+)?(td|tp)s?\b/);
    if(tdp){ out.push({kind:'items',count:clamp(NOMBRES[tdp[1]]||+tdp[1],1,30),what:tdp[2].toUpperCase(),subjectId:sub?.id||'',source:sentence}); continue; }
    const map=[[/travaill|boulot|job|shift/,'Travail salarié'],[/rendez[- ]?vous|\brdv\b|medecin|dentiste/,'Rendez-vous'],[/\btd\b/,'TD'],[/\btp\b/,'TP'],[/\bcours\b/,'Cours'],[/sortie|\bsors\b|soiree|amis|cinema|resto|anniversaire/,'Sortie entre amis'],[/famille|parents/,'Événement familial'],[/sport|danse|yoga|piscine|salle/,'Sport'],[/train|trajet|transport|avion/,'Transports'],[/vacances/,'Vacances'],[/repos/,'Repos']];
    const type=(map.find(([r])=>r.test(t))||[])[1];
    if(type && (date||times)){
      const allDay=!times && /toute la journee|journee|vacances|repos/.test(t);
      out.push({kind:'event',type,title:type,date:date||ref,start:times?.start||(allDay?'':'09:00'),end:times?.end||(allDay?'':'10:00'),allDay,
        note:!date?'Date non précisée : vérifie-la.':(!times&&!allDay?'Horaires non précisés : vérifie-les.':(times?.endGuessed?'Heure de fin supposée (1 h) : vérifie-la.':'')),source:sentence});
      continue;
    }
    out.push({kind:'unknown',source:sentence,why:'Je n’ai pas reconnu cette phrase. Utilise un formulaire ou reformule-la.'});
  }
  return out;
}

/* ===== EXPORTS : CSV, ICS, PDF, HTML imprimable ===== */
const csvCell = v => { let x=String(v??''); if(/^[=+\-@]/.test(x)) x="'"+x; return /[";\n]/.test(x)?`"${x.replace(/"/g,'""')}"`:x; };
function statsCSV(s,list=s.sessions){
  const rows=[['Date','Matière','Notion ou travail','Méthode','Minutes travaillées','Avancement ajouté (%)','Concentration /10','Compréhension /5','À revoir','Accompli','Difficultés']];
  for(const x of [...list].sort((a,b)=>a.date.localeCompare(b.date)))
    rows.push([x.date.split('-').reverse().join('/'),subjectOf(s,x.subjectId)?.name||'',notionOf(s,x.notionId)?.title||devoirOf(s,x.devoirId)?.title||'',x.method||'',x.minutes,x.progress||'',x.concentration||'',x.understanding||'',x.needReview?'oui':'non',x.done||'',x.difficulties||'']);
  return '\ufeff'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n');
}
const icsEsc = t => String(t||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
function icsFold(line){ const enc=new TextEncoder(); let out='',cur='',n=0; for(const ch of line){ const b=enc.encode(ch).length; if(n+b>73){ out+=cur+'\r\n '; cur=''; n=1; } cur+=ch; n+=b; } return out+cur; }
function buildICS(s,{includeExams=true}={}){
  const dt=(d,t)=>d.replace(/-/g,'')+'T'+t.replace(':','')+'00', day=d=>d.replace(/-/g,'');
  const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//My Study Diary//FR','CALSCALE:GREGORIAN','BEGIN:VTIMEZONE','TZID:Europe/Paris',
   'BEGIN:DAYLIGHT','TZOFFSETFROM:+0100','TZOFFSETTO:+0200','TZNAME:CEST','DTSTART:19700329T020000','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU','END:DAYLIGHT',
   'BEGIN:STANDARD','TZOFFSETFROM:+0200','TZOFFSETTO:+0100','TZNAME:CET','DTSTART:19701025T030000','RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU','END:STANDARD','END:VTIMEZONE'];
  for(const e of s.events){
    L.push('BEGIN:VEVENT',`UID:${e.id}@mystudydiary`,`DTSTAMP:${stamp}`,`SUMMARY:${icsEsc(e.title||e.type)}`,`CATEGORIES:${icsEsc(e.type)}`);
    const overnight=!e.allDay&&toMin(e.end)<=toMin(e.start);
    if(e.allDay) L.push(`DTSTART;VALUE=DATE:${day(e.date)}`,`DTEND;VALUE=DATE:${day(addDays(e.endDate||e.date,1))}`);
    else L.push(`DTSTART;TZID=Europe/Paris:${dt(e.date,e.start)}`,`DTEND;TZID=Europe/Paris:${dt(overnight?addDays(e.date,1):e.date,e.end)}`);
    if(e.recur&&e.recur!=='none'){
      let r=`RRULE:FREQ=${e.recur==='daily'?'DAILY':'WEEKLY'}`+(e.recur==='biweekly'?';INTERVAL=2':'');
      if(e.until) r+=`;UNTIL=${day(e.until)}${e.allDay?'':'T225959Z'}`;
      L.push(r);
      for(const x of e.except||[]) L.push(e.allDay?`EXDATE;VALUE=DATE:${day(x)}`:`EXDATE;TZID=Europe/Paris:${dt(x,e.start)}`);
    }
    L.push('END:VEVENT');
  }
  if(includeExams) for(const x of s.subjects.filter(x=>x.examDate))
    L.push('BEGIN:VEVENT',`UID:exam-${x.id}@mystudydiary`,`DTSTAMP:${stamp}`,`SUMMARY:${icsEsc('Examen · '+x.name)}`,`DTSTART;VALUE=DATE:${day(x.examDate)}`,`DTEND;VALUE=DATE:${day(addDays(x.examDate,1))}`,'END:VEVENT');
  for(const w of (s.devoirs||[]).filter(w=>w.status!=='Rendu'&&w.due))
    L.push('BEGIN:VEVENT',`UID:devoir-${w.id}@mystudydiary`,`DTSTAMP:${stamp}`,`SUMMARY:${icsEsc('À rendre · '+w.title+(w.dueTime?' (avant '+w.dueTime+')':''))}`,`DTSTART;VALUE=DATE:${day(w.due)}`,`DTEND;VALUE=DATE:${day(addDays(w.due,1))}`,'END:VEVENT');
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n')+'\r\n';
}
function planLines(s,from,to){
  const lines=[{t:`${s.settings.appName} · Planning du ${fmtDate(from,{day:'numeric',month:'long',year:'numeric'})} au ${fmtDate(to,{day:'numeric',month:'long',year:'numeric'})}`,b:true,sz:13},{t:''}];
  for(let d=from;d<=to;d=addDays(d,1)){
    const ev=eventsOn(s,d), tk=s.tasks.filter(t=>t.date===d&&t.status!=='reportée'), ex=s.subjects.filter(x=>x.examDate===d), dv=(s.devoirs||[]).filter(w=>w.due===d);
    if(!ev.length&&!tk.length&&!ex.length&&!dv.length) continue;
    lines.push({t:fmtDate(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'}).replace(/^./,c=>c.toUpperCase()),b:true,sz:11});
    for(const x of ex) lines.push({t:`   EXAMEN : ${x.name}`,b:true});
    for(const w of dv) lines.push({t:`   ${w.status==='Rendu'?'RENDU':'À RENDRE'}${w.dueTime?' avant '+w.dueTime:''} : ${w.title}`,b:true});
    const items=[...ev.map(e=>({k:e.s,t:`   ${e.allDay?'Journée':toHM(e.s)+' - '+toHM(e.e%1440)}   ${e.title||e.type} (${e.type})`})),
      ...tk.map(t=>({k:t.start?toMin(t.start):1500,t:`   [${t.status==='faite'?'x':' '}] ${t.start||'     '}  ${dur(t.minutes)} · ${subjectOf(s,t.subjectId)?.name||'Personnel'} · ${t.title}`}))].sort((a,b)=>a.k-b.k);
    lines.push(...items,{t:''});
  }
  return lines;
}
/* PDF texte minimal (Helvetica, accents français en WinAnsi) */
function buildPDF(lines){
  const MAP={'’':146,'‘':145,'“':147,'”':148,'–':150,'—':151,'…':133,'œ':156,'Œ':140,'€':128,'•':149};
  const enc=t=>[...String(t)].map(c=>{const k=MAP[c]||c.charCodeAt(0); if(k>255) return c==='→'?'->':'?'; const ch=String.fromCharCode(k); return '\\()'.includes(ch)?'\\'+ch:ch;}).join('');
  const wrapped=[];
  for(const l of lines){ const max=l.sz>=13?70:l.sz>=11?85:100; let t=l.t; while(t.length>max){ let i=t.lastIndexOf(' ',max); if(i<20)i=max; wrapped.push({...l,t:t.slice(0,i)}); t='        '+t.slice(i).trim(); } wrapped.push({...l,t}); }
  const pages=[]; for(let i=0;i<wrapped.length;i+=48) pages.push(wrapped.slice(i,i+48));
  if(!pages.length) pages.push([]);
  const obj=['<< /Type /Catalog /Pages 2 0 R >>','',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  const kids=[];
  pages.forEach(p=>{ let y=800, c='';
    for(const l of p){ c+=`BT /F${l.b?2:1} ${l.sz||9.5} Tf 40 ${y} Td (${enc(l.t)}) Tj ET\n`; y-=16; }
    const pid=obj.length+1; kids.push(`${pid} 0 R`);
    obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pid+1} 0 R >>`);
    obj.push(`<< /Length ${c.length} >>\nstream\n${c}endstream`);
  });
  obj[1]=`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  let pdf='%PDF-1.4\n'; const off=[];
  obj.forEach((o,i)=>{ off.push(pdf.length); pdf+=`${i+1} 0 obj\n${o}\nendobj\n`; });
  const x=pdf.length;
  pdf+=`xref\n0 ${obj.length+1}\n0000000000 65535 f \n`+off.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${obj.length+1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Uint8Array.from(pdf,c=>c.charCodeAt(0)&255);
}

/* ===== STOCKAGE (IndexedDB + repli localStorage), annulation, sauvegardes ===== */
const DB_NAME='mystudydiary', DB_STORE='kv'; // noms à ne jamais changer : ils préservent les données
const Store={ db:null, mode:'memoire', mem:{},
  async init(){
    try{
      this.db=await new Promise((res,rej)=>{ const r=indexedDB.open(DB_NAME,1);
        r.onupgradeneeded=()=>{ if(!r.result.objectStoreNames.contains(DB_STORE)) r.result.createObjectStore(DB_STORE); };
        r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); r.onblocked=()=>rej(new Error('bloqué')); setTimeout(()=>rej(new Error('délai')),4000); });
      this.mode='indexeddb';
    }catch(e){ try{ localStorage.setItem('msd_t','1'); localStorage.removeItem('msd_t'); this.mode='localstorage'; }catch(_){ this.mode='memoire'; } }
    try{ navigator.storage?.persist?.(); }catch(_){}
  },
  async get(k){
    if(this.mode==='indexeddb') return new Promise((res,rej)=>{ const r=this.db.transaction(DB_STORE).objectStore(DB_STORE).get(k); r.onsuccess=()=>res(r.result??null); r.onerror=()=>rej(r.error); });
    if(this.mode==='localstorage') return JSON.parse(localStorage.getItem('msd_'+k)||'null');
    return this.mem[k]??null;
  },
  async set(k,v){
    if(this.mode==='indexeddb') return new Promise((res,rej)=>{ const tx=this.db.transaction(DB_STORE,'readwrite'); tx.objectStore(DB_STORE).put(v,k); tx.oncomplete=()=>res(); tx.onerror=tx.onabort=()=>rej(tx.error); });
    if(this.mode==='localstorage') localStorage.setItem('msd_'+k,JSON.stringify(v)); else this.mem[k]=v;
  }
};
let S=defaultState();
const UNDO=[];
let saveError=false, loadFailed=false, saveQueue=Promise.resolve();
function persist(){
  if(loadFailed) return saveQueue; // ne jamais écraser des données qu'on n'a pas pu lire
  S.updatedAt=new Date().toISOString();
  const copy=JSON.parse(JSON.stringify(S));
  saveQueue=saveQueue.then(()=>Store.set('state',copy)).then(()=>{saveError=false;}).catch(()=>{ saveError=true; toast('⚠️ Enregistrement impossible. Exporte une sauvegarde dans les Paramètres.'); });
  return saveQueue;
}
/* Toute modification passe par commit : enregistrée et annulable */
function commit(label,fn,{quiet=false}={}){
  const before=JSON.stringify(S);
  fn(S);
  UNDO.push({label,before}); if(UNDO.length>25) UNDO.shift();
  persist(); render();
  if(!quiet) toast(label,true);
}
function undo(){
  const u=UNDO.pop(); if(!u) return toast('Rien à annuler.');
  const timer=S.timer;
  S=JSON.parse(u.before); S.timer=timer;
  persist(); render(); toast('Annulé : '+u.label);
}
/* Une copie par jour, 7 jours conservés ; plus une copie avant toute opération risquée */
async function snapshot(reason){
  try{
    const list=(await Store.get('snapshots'))||[];
    if(reason==='quotidienne'&&list.some(x=>x.day===today()&&x.reason===reason)) return;
    if(!S.subjects.length&&!S.events.length&&!S.tasks.length&&!S.devoirs.length&&!S.journal.length&&!Object.keys(S.moods).length) return;
    list.push({day:today(),at:new Date().toISOString(),reason,data:JSON.stringify(S)});
    await Store.set('snapshots',list.slice(-10));
  }catch(_){}
}
async function loadState(){
  await Store.init();
  try{ const raw=await Store.get('state'); S=migrate(raw); if(raw&&raw.schema!==SCHEMA) await Store.set('before-migration',raw); }
  catch(e){ loadFailed=true; S=defaultState(); S.settings.onboarded=true; }
  if(!loadFailed) snapshot('quotidienne');
}

/* ===== COMPOSANTS D'INTERFACE ===== */
const $=(q,r=document)=>r.querySelector(q), $$=(q,r=document)=>[...r.querySelectorAll(q)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ACT={};
const COLORS=['#D97A9B','#E8A5B5','#F4A9C4','#B79AD6','#9DBB91','#D9A98F','#8FB4C9','#D8B45A'];
const ICON={
  bow:'<svg viewBox="0 0 64 48" aria-hidden="true"><path d="M30 20C20 4 3 4 5 17s16 12 25 6zM34 20C44 4 61 4 59 17s-16 12-25 6z" fill="#F8C8DC" stroke="#D97A9B" stroke-width="2.5" stroke-linejoin="round"/><path d="M29 25L19 45l8-3 4 5 4-21M35 25l10 20-8-3-4 5-3-21" fill="#E8A5B5" stroke="#D97A9B" stroke-width="2" stroke-linejoin="round"/><rect x="26" y="16" width="12" height="12" rx="5" fill="#D97A9B"/></svg>',
  flower:'<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="#F8C8DC" stroke="#D97A9B" stroke-width="1.2">'+[0,72,144,216,288].map(a=>`<ellipse cx="20" cy="10" rx="6.5" ry="9" transform="rotate(${a} 20 20)"/>`).join('')+'</g><circle cx="20" cy="20" r="5" fill="#F6D98B"/></svg>',
  home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', cal:'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5', book:'M4 5c3-2 6-1 8 1 2-2 5-3 8-1v13c-3-2-6-1-8 1-2-2-5-3-8-1zM12 6v13',
  file:'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5',
  leaf:'M5 19C4 9 11 4 20 4c1 9-5 16-15 15zM5 19l9-9', list:'M9 6h11M9 12h11M9 18h11M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2', clock:'M12 7v6l4 2M12 3a9 9 0 100 18 9 9 0 000-18z',
  heart:'M12 20S3 14 3 8.500a4.500 4.500 0 019-1 4.500 4.500 0 019 1C21 14 12 20 12 20z', pen:'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', moon:'M20 14A8 8 0 1110 4a7 7 0 0010 10z',
  chart:'M4 20V4M4 20h16M8 16v-5M12 16V7M16 16v-8', spark:'M12 3l2.500 6.500L21 12l-6.500 2.500L12 21l-2.500-6.500L3 12l6.500-2.500z', star:'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.100 1.2-6.2L3 9.600l6.3-.8z',
  gear:'M12 9a3 3 0 100 6 3 3 0 000-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100', more:'M5 12h.01M12 12h.01M19 12h.01'
};
const svg=n=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
function toast(msg,canUndo){
  const el=$('#toast'); if(!el) return;
  el.innerHTML=`<span>${esc(msg)}</span>${canUndo&&UNDO.length?'<button class="btn sm" data-act="undo">Annuler</button>':''}`;
  el.hidden=false; clearTimeout(toast.t); toast.t=setTimeout(()=>el.hidden=true,canUndo?6000:3800);
}
let modalSubmit=null, modalDirty=false;
function openModal(title,body,{onSubmit=null,submit='Enregistrer',extra='',cancel='Fermer'}={}){
  modalSubmit=onSubmit; modalDirty=false;
  const m=$('#modal');
  m.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button type="button" class="x" data-act="close" aria-label="Fermer">×</button></header><form id="mform" novalidate><div class="body">${body}<p class="err" id="merr" role="alert" hidden></p></div><footer>${extra}<span class="grow"></span><button type="button" class="btn ghost" data-act="close">${cancel}</button>${onSubmit?`<button class="btn primary" type="submit">${submit}</button>`:''}</footer></form></div>`;
  m.hidden=false; document.body.classList.add('locked');
}
function closeModal(){ $('#modal').hidden=true; $('#modal').innerHTML=''; modalSubmit=null; document.body.classList.remove('locked'); }
function confirmBox(title,text,label,fn){ openModal(title,`<p>${esc(text)}</p>`,{submit:label,cancel:'Annuler',onSubmit:()=>{closeModal();fn();return false;}}); }
const opt=(list,val)=>list.map(o=>{const [v,l]=Array.isArray(o)?o:[o,o];return `<option value="${esc(v)}" ${String(v)===String(val??'')?'selected':''}>${esc(l)}</option>`}).join('');
/* Champs de formulaire déclaratifs : {n,l,t,o,v,req,min,max,step,help,half} */
function field(f,values={}){
  const v=values[f.n]??f.v??'', id='f_'+f.n, a=`id="${id}" name="${f.n}"`;
  if(f.t==='html') return f.html;
  if(f.t==='check') return `<label class="check"><input type="checkbox" ${a} ${v?'checked':''}> <span>${esc(f.l)}</span></label>`;
  if(f.t==='multi') return `<fieldset><legend>${esc(f.l)}</legend><div class="chips">${f.o.map(o=>{const [val,lab]=Array.isArray(o)?o:[o,o];return `<label class="chip pick"><input type="checkbox" name="${f.n}" value="${esc(val)}" ${(v||[]).map(String).includes(String(val))?'checked':''}><span>${esc(lab)}</span></label>`}).join('')}</div></fieldset>`;
  if(f.t==='scale'){ const max=f.max||5, min=f.min??1; return `<fieldset><legend>${esc(f.l)} <small>${f.help||''}</small></legend><div class="scale">${Array.from({length:max-min+1},(_,i)=>i+min).map(i=>`<label><input type="radio" name="${f.n}" value="${i}" ${String(v)===String(i)?'checked':''}><span>${i}</span></label>`).join('')}</div></fieldset>`; }
  if(f.t==='color') return `<fieldset><legend>${esc(f.l)}</legend><div class="swatches">${COLORS.map(c=>`<label><input type="radio" name="${f.n}" value="${c}" ${c===(v||COLORS[0])?'checked':''}><span style="background:${c}"></span></label>`).join('')}</div></fieldset>`;
  let input;
  if(f.t==='select') input=`<select ${a}>${opt(f.o,v)}</select>`;
  else if(f.t==='textarea') input=`<textarea ${a} rows="${f.rows||3}" placeholder="${esc(f.ph||'')}">${esc(v)}</textarea>`;
  else input=`<input type="${f.t||'text'}" ${a} value="${esc(v)}" placeholder="${esc(f.ph||'')}" ${f.min!=null?`min="${f.min}"`:''} ${f.max!=null?`max="${f.max}"`:''} ${f.step?`step="${f.step}"`:''} ${f.req?'required':''}>`;
  return `<div class="fld ${f.half?'half':''}"><label for="${id}">${esc(f.l)}${f.req?' *':''}</label>${input}${f.help?`<small>${esc(f.help)}</small>`:''}</div>`;
}
const fieldsHTML=(fields,values)=>`<div class="fgrid">${fields.map(f=>{const h=field(f,values);return f.half?h:`<div class="full">${h}</div>`}).join('')}</div>`;
function readForm(form,fields){
  const out={};
  for(const f of fields){
    if(f.t==='html') continue;
    if(f.t==='multi') out[f.n]=$$(`[name="${f.n}"]:checked`,form).map(x=>x.value);
    else if(f.t==='check') out[f.n]=!!$(`[name="${f.n}"]`,form)?.checked;
    else if(f.t==='scale'||f.t==='color'){ const x=$(`[name="${f.n}"]:checked`,form); out[f.n]=x?(f.t==='scale'?+x.value:x.value):(f.t==='scale'?null:COLORS[0]); }
    else { const x=$(`[name="${f.n}"]`,form); let v=x?x.value.trim():''; if(f.t==='number') v=v===''?'':+v; out[f.n]=v; }
  }
  return out;
}
function formModal(title,fields,values,save,opts={}){
  openModal(title,fieldsHTML(fields,values),{...opts,onSubmit:form=>{
    const data=readForm(form,fields);
    for(const f of fields){
      if(f.req&&(data[f.n]===''||data[f.n]==null)) return `Le champ « ${f.l} » est nécessaire.`;
      if(f.t==='number'&&data[f.n]!==''&&((f.min!=null&&data[f.n]<f.min)||(f.max!=null&&data[f.n]>f.max))) return `« ${f.l} » doit être compris entre ${f.min} et ${f.max??'…'}.`;
    }
    return save(data);
  }});
}
/* éléments communs */
const bar=(pct,color)=>`<div class="bar" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${clamp(pct,0,100)}%;${color?`background:${esc(color)}`:''}"></i></div>`;
const dot=c=>`<i class="dot" style="background:${esc(c||'#cbb')}"></i>`;
const empty=(text,btn='')=>`<div class="empty">${ICON.flower}<p>${text}</p>${btn}</div>`;
const btn=(label,act,cls='',data='')=>`<button type="button" class="btn ${cls}" data-act="${act}" ${data}>${label}</button>`;
const card=(title,body,{action='',cls=''}={})=>`<section class="card ${cls}">${title?`<div class="card-h"><h2>${title}</h2>${action}</div>`:''}${body}</section>`;
const pageHead=(title,sub,actions='')=>`<header class="page-h"><div><h1>${title}</h1>${sub?`<p>${sub}</p>`:''}</div><div class="row">${actions}</div></header>`;
const tabs=(list,cur,act)=>`<div class="tabs" role="tablist">${list.map(([v,l])=>`<button type="button" role="tab" aria-selected="${v===cur}" data-act="${act}" data-v="${v}">${l}</button>`).join('')}</div>`;

/* ===== GRAPHIQUES SVG ===== */
const PAL=['#D97A9B','#B79AD6','#9DBB91','#E8A5B5','#D9A98F','#8FB4C9','#F4A9C4','#D8B45A','#C5B0DD','#B5CDA9','#C98F9F'];
const noData='<p class="muted">Pas encore de données sur cette période.</p>';
function barChart(labels,series,{fmt=v=>v,unit=''}={}){
  const max=Math.max(0,...series.flatMap(s=>s.values)); if(!max) return noData;
  const W=600,H=210,L=40,B=24,top=Math.ceil(max*1.1*2)/2, n=labels.length, slot=(W-L-4)/n, bw=Math.max(2,Math.min(34,slot*.7/series.length));
  let g='';
  for(let i=0;i<=2;i++){ const y=10+(H-B-10)*(1-i/2); g+=`<line x1="${L}" x2="${W}" y1="${y}" y2="${y}" class="grid"/><text x="${L-5}" y="${y+4}" text-anchor="end">${+(top*i/2).toFixed(1)}${unit}</text>`; }
  labels.forEach((lab,i)=>{
    const x=L+i*slot+(slot-bw*series.length)/2;
    series.forEach((s,j)=>{ const v=s.values[i]||0, h=(H-B-10)*v/top, tip=`${lab} · ${s.name} : ${fmt(v)}`; if(v) g+=`<rect x="${x+j*bw}" y="${H-B-h}" width="${bw-1}" height="${h}" rx="${Math.min(4,bw/2)}" fill="${s.color}" data-tip="${esc(tip)}"><title>${esc(tip)}</title></rect>`; });
    if(i%Math.ceil(n/8)===0) g+=`<text x="${L+i*slot+slot/2}" y="${H-7}" text-anchor="middle">${esc(lab)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${g}</svg>${series.length>1?legend(series.map(s=>[s.name,s.color])):''}`;
}
const legend=items=>`<ul class="legend">${items.map(([l,c])=>`<li>${dot(c)}${esc(l)}</li>`).join('')}</ul>`;
function donut(items,{fmt=v=>v}={}){
  items=items.filter(i=>i.value>0); const tot=sum(items,i=>i.value); if(!tot) return noData;
  let off=25, g='';
  for(const i of items){ const p=i.value/tot*100, tip=`${i.label} : ${fmt(i.value)} (${Math.round(p)} %)`; g+=`<circle r="15.9155" cx="21" cy="21" fill="none" stroke="${i.color}" stroke-width="7" stroke-dasharray="${p} ${100-p}" stroke-dashoffset="${off}" data-tip="${esc(tip)}"><title>${esc(tip)}</title></circle>`; off=(off-p+100)%100; }
  return `<div class="donut"><svg viewBox="0 0 42 42">${g}</svg><ul>${items.map(i=>`<li>${dot(i.color)}<span>${esc(i.label)}</span><b>${esc(fmt(i.value))}</b></li>`).join('')}</ul></div>`;
}
function lineChart(labels,series,{min=1,max=10}={}){
  if(!series.some(s=>s.values.some(v=>v!=null))) return noData;
  const W=600,H=200,L=28,B=24,n=labels.length, X=i=>L+8+(n<2?(W-L-16)/2:i*(W-L-16)/(n-1)), Y=v=>10+(H-B-10)*(1-(v-min)/(max-min));
  let g='';
  for(const v of [min,(min+max)/2,max]) g+=`<line x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${L-5}" y="${Y(v)+4}" text-anchor="end">${v}</text>`;
  labels.forEach((l,i)=>{ if(i%Math.ceil(n/7)===0) g+=`<text x="${X(i)}" y="${H-7}" text-anchor="middle">${esc(l)}</text>`; });
  for(const s of series){
    const pts=s.values.map((v,i)=>v==null?null:[X(i),Y(v),v,labels[i]]).filter(Boolean);
    g+=`<polyline fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" points="${pts.map(p=>p[0]+','+p[1]).join(' ')}"/>`;
    g+=pts.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${s.color}" data-tip="${esc(`${p[3]} · ${s.name} : ${p[2]}`)}"><title>${esc(`${p[3]} · ${s.name} : ${p[2]}`)}</title></circle>`).join('');
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${g}</svg>${legend(series.map(s=>[s.name,s.color]))}`;
}
function scatter(pts,xl,yl){
  const W=300,H=190,L=34,B=30;
  const xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]), x0=Math.min(...xs), x1=Math.max(...xs)||1, y1=Math.max(...ys)||1;
  const X=v=>L+8+(x1===x0?.5:(v-x0)/(x1-x0))*(W-L-18), Y=v=>10+(1-v/y1)*(H-B-14);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}"><line x1="${L}" y1="${H-B}" x2="${W}" y2="${H-B}" class="grid"/><line x1="${L}" y1="8" x2="${L}" y2="${H-B}" class="grid"/>${pts.map(p=>`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="5" fill="#D97A9B" fill-opacity=".65" data-tip="${esc(`${fmtShort(p[2])} · ${xl} ${p[0]} · ${yl} ${+p[1].toFixed(1)}`)}"/>`).join('')}<text x="${L-4}" y="14" text-anchor="end">${+y1.toFixed(1)}</text><text x="${L-4}" y="${H-B}" text-anchor="end">0</text><text x="${L+8}" y="${H-18}">${x0}</text><text x="${W-4}" y="${H-18}" text-anchor="end">${x1}</text><text x="${(W+L)/2}" y="${H-3}" text-anchor="middle">${esc(xl)} → · ${esc(yl)} ↑</text></svg>`;
}
function pearson(p){ const n=p.length, mx=sum(p,a=>a[0])/n, my=sum(p,a=>a[1])/n; const c=sum(p,a=>(a[0]-mx)*(a[1]-my)), d=Math.sqrt(sum(p,a=>(a[0]-mx)**2)*sum(p,a=>(a[1]-my)**2)); return d?c/d:null; }

/* ===== ACCUEIL, TÂCHES, MATIÈRES, NOTIONS ===== */
const UI={planView:'semaine',planDate:null,todoDate:null,notionFilter:{subject:'',status:'',q:''},openSub:null,stats:{period:'30',from:'',to:'',subject:''},moodDate:null,moodMonth:null,journalQ:'',proposals:null,assistantText:'',bilanDate:null,onb:0};
const subName=id=>subjectOf(S,id)?.name||'Personnel';
const subColor=id=>subjectOf(S,id)?.color||'#C9AEB6';
const minutesOn=d=>sum(S.sessions.filter(x=>x.date===d),x=>x.minutes);
const tasksOn=d=>S.tasks.filter(t=>t.date===d&&t.status!=='reportée').sort((a,b)=>(a.start||'99').localeCompare(b.start||'99'));
const STATUT_PCT={'Non commencé':0,'À découvrir':0,'En cours d’apprentissage':.25,'Compris mais non mémorisé':.5,'À consolider':.7,'À revoir':.55,'Maîtrisé':1};
function progressOf(subjectId){
  const ns=S.notions.filter(n=>(!subjectId||n.subjectId===subjectId)&&kindOf(n)!=='AF'); if(!ns.length) return null;
  return sum(ns,n=>(+n.minutes||45)*STATUT_PCT[n.status])/sum(ns,n=>+n.minutes||45)*100;
}
const futureExams=()=>S.subjects.filter(x=>x.examDate&&x.examDate>=today()).sort((a,b)=>a.examDate.localeCompare(b.examDate));
const toReview=(k=6)=>S.notions.filter(n=>(n.nextReview&&n.nextReview<=today()&&n.status!=='Non commencé')||n.status==='À revoir').sort((a,b)=>priorityScore(S,b,today())-priorityScore(S,a,today())).slice(0,k);
const overdue=()=>S.tasks.filter(t=>t.date<today()&&(t.status==='à faire'||(t.status==='reportée'&&!t.auto&&!t.movedTo))&&!t.dismissed&&devoirOf(S,t.devoirId)?.status!=='Rendu'&&diffDays(t.date,today())<=14);

function taskRow(t){
  const done=t.status==='faite';
  return `<li class="task ${done?'done':''}" style="--c:${esc(subColor(t.subjectId))}">
    <button type="button" class="tick" role="checkbox" aria-checked="${done}" aria-label="Terminer : ${esc(t.title)}" data-act="toggleTask" data-id="${t.id}">${done?'♥':''}</button>
    <button type="button" class="task-main" data-act="editTask" data-id="${t.id}"><span class="task-title">${esc(t.title)}</span>
    <span class="meta">${dot(subColor(t.subjectId))}${esc(subName(t.subjectId))} · ${t.start?`${t.start}–${toHM(toMin(t.start)+ +t.minutes)}`:'sans créneau'} · ${dur(t.minutes)} · ${esc(t.method||'Autre')}</span>
    <span class="meta"><span class="tag p${t.priority||2}">Priorité ${PRIOS[t.priority||2].toLowerCase()}</span><span class="tag">${t.status}${t.status==='partielle'?` ${t.pct||50} %`:''}</span>${t.actual?`<span class="tag">réel : ${dur(t.actual)}</span>`:''}${t.auto?'':'<span class="tag">perso</span>'}</span></button>
    ${done?'':`<button type="button" class="play" data-act="startTask" data-id="${t.id}" aria-label="Lancer le chronomètre">▶</button>`}</li>`;
}
const taskList=(list,none)=>list.length?`<ul class="tasks">${list.map(taskRow).join('')}</ul>`:empty(none);

function essentialsBlock(d){
  const es=S.essentials[d]||[];
  return `<ol class="essentials">${es.map((e,i)=>`<li class="${e.done?'done':''}"><button type="button" class="tick" role="checkbox" aria-checked="${!!e.done}" data-act="essToggle" data-d="${d}" data-i="${i}" aria-label="${esc(e.text)}">${e.done?'★':''}</button><span>${esc(e.text)}</span><button type="button" class="x" data-act="essDel" data-d="${d}" data-i="${i}" aria-label="Retirer">×</button></li>`).join('')}</ol>
  ${es.length<3?`<div class="row">${btn('+ Ajouter','essAdd','sm',`data-d="${d}"`)}${tasksOn(d).length?btn('Proposer depuis la to-do','essSuggest','sm ghost',`data-d="${d}"`):''}</div>`:'<p class="muted">Trois priorités au maximum, c’est suffisant.</p>'}`;
}
function viewAccueil(){
  const d=today(), exams=futureExams(), tk=tasksOn(d), planned=sum(tk,t=>t.minutes), real=minutesOn(d), left=Math.min(sum(tk.filter(t=>t.status!=='faite'),t=>Math.max(0,t.minutes-(t.actual||0))),Math.max(0,planned-real));
  const mood=S.moods[d], msg=MESSAGES[Math.abs(diffDays('2026-01-01',d))%MESSAGES.length], gp=progressOf(), od=overdue(), rv=toReview();
  const evs=[]; for(let i=0;i<21&&evs.length<6;i++){ const x=addDays(d,i); for(const e of eventsOn(S,x)) if(!e.suite&&e.type!=='Sommeil'&&(i>0||e.e>nowMin())&&evs.length<6) evs.push({d:x,t:e.title||e.type,h:e.allDay?'journée':toHM(e.s)}); for(const s of S.subjects) if(s.examDate===x&&evs.length<6) evs.push({d:x,t:'Examen · '+s.name,h:''}); for(const w of S.devoirs) if(w.due===x&&w.status!=='Rendu'&&evs.length<6) evs.push({d:x,t:'À rendre · '+w.title,h:w.dueTime||''}); }
  const count=exams.length?`<div class="count"><b>${diffDays(d,exams[0].examDate)}</b><span>jour(s) avant ${esc(exams[0].name)}</span></div>${exams.length>1?`<p class="muted">Dernier examen renseigné dans ${diffDays(d,exams[exams.length-1].examDate)} jours.</p>`:''}`:`<p>Aucune date d’examen renseignée.</p>${btn('Gérer mes matières','go','sm','data-v="matieres"')}`;
  return `<div class="hero"><div class="hero-bow">${ICON.bow}</div><p class="date">${fmtDate(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p><h1>Bonjour${S.settings.prenom?' '+esc(S.settings.prenom):''} <span aria-hidden="true">♡</span></h1><p class="quote">${msg}</p></div>
  <div class="quick">${[['chrono','clock','Chrono'],['todo','list','To-do'],['planning','cal','Agenda'],['notions','leaf','Notions'],['humeur','heart','Humeur'],['assistant','spark','Assistant'],['bilan','moon','Bilan'],['stats','chart','Stats'],['devoirs','file','Rendus'],['journal','pen','Journal']].map(([v,i,l])=>`<button type="button" data-act="go" data-v="${v}">${svg(i)}<span>${l}</span></button>`).join('')}</div>
  <div class="grid-cards">
  ${card('Temps du jour',`<div class="kpis"><div><b>${dur(planned)}</b><span>prévues</span></div><div><b>${dur(real)}</b><span>effectuées</span></div><div><b>${dur(left)}</b><span>restant au planning</span></div></div>${bar(planned?real/planned*100:0)}`)}
  ${card('Mes examens',count+(exams.length?`<ul class="plain">${exams.slice(0,4).map(x=>`<li>${dot(x.color)}<span class="grow">${esc(x.name)}</span><b>${fmtShort(x.examDate)}</b></li>`).join('')}</ul>`:''),{cls:'lilac'})}
  ${card('Objectifs essentiels du jour',essentialsBlock(d),{cls:'blush'})}
  ${card('Ma to-do d’aujourd’hui',(od.length?`<p class="note">${od.length} tâche(s) des derniers jours attendent un nouveau créneau. ${btn('Les voir','go','sm','data-v="todo"')}</p>`:'')+taskList(tk,S.planInfo?'Rien de prévu aujourd’hui. Le repos compte aussi.':'Ta to-do se remplira dès que ton planning sera généré.'),{cls:'wide',action:btn('+ Tâche','addTask','sm',`data-d="${d}"`)})}
  ${homeDevoirs()}
  ${card('Mon humeur',mood?`<p class="big-emo">${(mood.emotions||[]).map(e=>(EMOTIONS.find(x=>x[0]===e)||[])[1]).join(' ')||'🌸'}</p><p>Humeur : <b>${mood.humeur??'–'}/10</b> · Énergie : <b>${mood.energie??'–'}/10</b></p>${btn('Modifier','go','sm ghost','data-v="humeur"')}`:`<p>Humeur et énergie non renseignées aujourd’hui.</p>${btn('Comment je me sens','go','sm','data-v="humeur"')}`,{cls:'sage'})}
  ${card('Prochains événements',evs.length?`<ul class="plain">${evs.map(e=>`<li><b class="when">${fmtShort(e.d)}</b><span class="grow">${esc(e.t)}</span><small>${e.h}</small></li>`).join('')}</ul>`:'<p class="muted">Aucun événement à venir.</p>',{action:btn('+ Événement','addEvent','sm')})}
  ${card('Ma progression',gp==null?'<p class="muted">Ajoute des notions pour suivre ta progression.</p>':`<p class="pct"><b>${Math.round(gp)} %</b> au global</p>${bar(gp)}<ul class="progress-list">${S.subjects.map(x=>{const p=progressOf(x.id);return `<li><span>${esc(x.name)}</span><small>${p==null?'aucune notion':Math.round(p)+' %'}</small>${bar(p||0,x.color)}</li>`}).join('')}</ul><small class="muted">Estimation basée sur le statut de tes notions, pondérée par leur durée.</small>`)}
  ${card('À revoir en priorité',rv.length?`<ul class="plain">${rv.map(n=>`<li>${dot(subColor(n.subjectId))}<button type="button" class="link grow" data-act="editNotion" data-id="${n.id}">${esc(n.title)}</button>${btn('▶','startNotion','sm',`data-id="${n.id}" aria-label="Travailler"`)}</li>`).join('')}</ul>`:'<p class="muted">Aucune notion en attente de révision.</p>')}
  </div>`;
}

/* ----- tâches ----- */
function finishLearning(n,date){ if(kindOf(n)==='AF'){ Object.assign(n,{status:'Maîtrisé',progress:100,nextReview:'',lastReview:date}); return; } n.status='Compris mais non mémorisé'; n.progress=0; n.step=0; n.lastReview=date; n.reviewCount=(n.reviewCount||0)+1; n.nextReview=addDays(date,S.settings.intervals[0]||1); }
function addProgress(n,pct,date){
  if(!n||!(pct>0)) return;
  n.progress=clamp((n.progress||0)+pct,0,100);
  if(LEARN.includes(n.status)){ n.status='En cours d’apprentissage'; if(n.progress>=100) finishLearning(n,date); }
}
/* Reporter le résultat d'une tâche sur sa notion (une seule fois, réversible) */
function applyTask(s,t){
  if(t.devoirId){ const w=devoirOf(s,t.devoirId); if(w&&!t.devAdded&&w.status!=='Rendu') t.devAdded=addWork(w,(+w.minutes?(+t.minutes/w.minutes)*100:0)); return; }
  const n=notionOf(s,t.notionId); if(!n||t.applied) return;
  t.applied=JSON.stringify(n);
  const d=t.date>today()?today():t.date;
  if(t.kind==='review'||!LEARN.includes(n.status)) applyReview(s,n,{date:d});
  else { const rem=remainingMin(n); addProgress(n,rem?(+t.minutes/rem)*(100-(n.progress||0)):100,d); if(LEARN.includes(n.status)&&remainingMin(n)<10) finishLearning(n,d); }
}
function revertTask(s,t){ if(t.devAdded){ const w=devoirOf(s,t.devoirId); if(w) w.progress=clamp((w.progress||0)-t.devAdded,0,100); delete t.devAdded; } if(t.applied){ const i=s.notions.findIndex(n=>n.id===t.notionId); if(i>=0) s.notions[i]=JSON.parse(t.applied); delete t.applied; } if(t.chapterId){ const c=s.chapters.find(c=>c.id===t.chapterId); if(c) c.done=false; } }
ACT.toggleTask=el=>{
  const t=S.tasks.find(x=>x.id===el.dataset.id); if(!t) return;
  const done=t.status==='faite';
  commit(done?'Tâche rouverte':'Bravo, une tâche de faite ♡',s=>{ const x=s.tasks.find(y=>y.id===t.id); if(done){ x.status='à faire'; revertTask(s,x);} else { x.status='faite'; applyTask(s,x); } });
};
function taskFields(){ return [
  {n:'title',l:'Tâche précise',req:true,ph:'Ex. : refaire l’exercice 3 sur l’alignement'},
  {n:'subjectId',l:'Matière',t:'select',half:true,o:[['','Personnel / sans matière'],...S.subjects.map(x=>[x.id,x.name])]},
  {n:'notionId',l:'Notion',t:'select',half:true,o:[['','Aucune'],...S.notions.map(n=>[n.id,`${subName(n.subjectId)} · ${withKind(kindOf(n),n.title)}`])]},
  {n:'method',l:'Type de travail',t:'select',half:true,o:[...METHODES,'Autre']},
  {n:'priority',l:'Priorité',t:'select',half:true,o:Object.entries(PRIOS)},
  {n:'date',l:'Date',t:'date',half:true,req:true},{n:'start',l:'Début suggéré',t:'time',half:true,help:'Vide = créneau libre automatique'},
  {n:'minutes',l:'Durée estimée (min)',t:'number',half:true,min:5,max:480,req:true},{n:'actual',l:'Durée réelle (min)',t:'number',half:true,min:0,max:1000},
  {n:'status',l:'Statut',t:'select',half:true,o:['à faire','partielle','faite','reportée']},{n:'pct',l:'Part accomplie si partielle (%)',t:'number',half:true,min:0,max:100}
];}
function taskModal(t,isNew){
  const extra=isNew?'':`${btn('Reprogrammer au mieux','reschedule','ghost',`data-id="${t.id}"`)}${btn('→ Lendemain','postpone','ghost',`data-id="${t.id}"`)}${btn('Supprimer','delTask','danger',`data-id="${t.id}"`)}`;
  formModal(isNew?'Nouvelle tâche':'Modifier la tâche',taskFields(),t,data=>{
    if(data.notionId){ const n=notionOf(S,data.notionId); data.subjectId=n.subjectId; }
    data.priority=+data.priority;
    if(!data.start){ const sl=findSlot({...S,tasks:S.tasks.filter(x=>x.id!==t.id)},{...t,...data},data.date); if(sl&&sl.date===data.date) data.start=sl.start; }
    if(data.start){
      const a=toMin(data.start), b=a+data.minutes;
      const clash=eventsOn(S,data.date).find(e=>a<e.e&&b>e.s);
      if(clash&&data.status==='à faire') return `Ce créneau chevauche « ${clash.title||clash.type} ». Choisis un autre horaire ou laisse-le vide.`;
    }
    closeModal();
    commit(isNew?'Tâche ajoutée':'Tâche modifiée',s=>{
      let x=s.tasks.find(y=>y.id===t.id);
      if(!x){ x={...t}; s.tasks.push(x); }
      const was=x.status;
      Object.assign(x,data,{actual:+data.actual||0,locked:true});
      if(was!=='faite'&&x.status==='faite') applyTask(s,x);
      if(was==='faite'&&x.status!=='faite') revertTask(s,x);
    });
    return false;
  },{extra});
}
ACT.addTask=el=>taskModal({id:uid(),date:el.dataset.d||today(),minutes:30,priority:2,method:'Active recall',status:'à faire',auto:false,subjectId:'',notionId:'',kind:'manual',actual:0},true);
ACT.editTask=el=>{ const t=S.tasks.find(x=>x.id===el.dataset.id); if(t) taskModal(t,false); };
ACT.delTask=el=>{ closeModal(); commit('Tâche supprimée',s=>s.tasks=s.tasks.filter(t=>t.id!==el.dataset.id)); };
function moveTask(s,id,pos){
  const t=s.tasks.find(x=>x.id===id); if(!t) return;
  // une tâche passée reste dans l'historique ; on en crée une copie reprogrammée
  if(t.date<today()){ t.status='reportée'; t.movedTo=pos.date; s.tasks.push({...t,id:uid(),date:pos.date,start:pos.start,status:'à faire',actual:0,locked:true,movedTo:undefined,applied:undefined,devAdded:undefined}); }
  else Object.assign(t,{date:pos.date,start:pos.start,status:'à faire',locked:true});
}
ACT.reschedule=el=>{
  const t=S.tasks.find(x=>x.id===el.dataset.id), now=today();
  const from=t.date>now?t.date:now;
  const pos=findSlot(S,t,t.date===from&&t.date>=now&&el.closest('#modal')?addDays(from,1):from);
  if(!pos) return toast('Aucun créneau libre trouvé avant l’examen. Raccourcis la tâche ou ajuste tes disponibilités.');
  confirmBox('Reprogrammer',`Nouveau créneau proposé : ${fmtDate(pos.date)} à ${pos.start}. Ce n’est pas un échec, juste un ajustement.`,'Valider ce créneau',()=>commit('Tâche reprogrammée',s=>moveTask(s,t.id,pos)));
};
ACT.postpone=el=>{
  const t=S.tasks.find(x=>x.id===el.dataset.id), d=addDays(t.date>today()?t.date:today(),1);
  const sl=freeSlots(S,d,S.tasks.filter(x=>x.id!==t.id)).find(([a,b])=>b-a>=t.minutes);
  closeModal(); commit(sl?'Tâche reportée au lendemain':'Reportée au lendemain, sans créneau libre',s=>moveTask(s,t.id,{date:d,start:sl?toHM(sl[0]):''}));
};
ACT.dismissTask=el=>commit('Tâche classée, gardée dans l’historique',s=>{ const t=s.tasks.find(x=>x.id===el.dataset.id); t.dismissed=true; t.status='reportée'; });
ACT.essAdd=el=>formModal('Objectif essentiel',[{n:'text',l:'Mon objectif',req:true}],{},v=>{closeModal();commit('Objectif ajouté',s=>{(s.essentials[el.dataset.d]??=[]).length<3&&s.essentials[el.dataset.d].push({text:v.text,done:false});});return false;});
ACT.essSuggest=el=>commit('Priorités proposées',s=>{ const d=el.dataset.d, l=(s.essentials[d]??=[]); for(const t of tasksOn(d).filter(t=>t.status!=='faite').sort((a,b)=>a.priority-b.priority)){ if(l.length>=3) break; if(!l.some(e=>e.text===t.title)) l.push({text:t.title,done:false}); } });
ACT.essToggle=el=>commit('Objectif mis à jour',s=>{const e=s.essentials[el.dataset.d][+el.dataset.i];e.done=!e.done;},{quiet:true});
ACT.essDel=el=>commit('Objectif retiré',s=>s.essentials[el.dataset.d].splice(+el.dataset.i,1));

function viewTodo(){
  const d=UI.todoDate||today(), tk=tasksOn(d), od=overdue(), done=tk.filter(t=>t.status==='faite').length;
  return pageHead('To-do list',`${fmtDate(d)} · ${done}/${tk.length} terminée(s)`,btn('+ Tâche','addTask','primary',`data-d="${d}"`))+
  `<div class="datenav">${btn('‹','todoNav','ghost','data-n="-1" aria-label="Jour précédent"')}<input type="date" id="todoDate" value="${d}" data-change="todoDate" aria-label="Date">${btn('›','todoNav','ghost','data-n="1" aria-label="Jour suivant"')}${d!==today()?btn('Aujourd’hui','todoNav','sm','data-n="0"'):''}</div>
  ${card('Objectifs essentiels',essentialsBlock(d),{cls:'blush'})}
  ${card('Tâches du jour',(tk.length?bar(done/tk.length*100):'')+taskList(tk,'Aucune tâche ce jour-là.'))}
  ${od.length?card('En attente d’un nouveau créneau',`<p class="muted">Rien de grave : choisis ce que tu reprogrammes.</p><ul class="plain">${od.map(t=>`<li><span class="grow">${esc(t.title)}<small> · prévue le ${fmtShort(t.date)}</small></span>${btn('Reprogrammer','reschedule','sm',`data-id="${t.id}"`)}${btn('Classer','dismissTask','sm ghost',`data-id="${t.id}"`)}</li>`).join('')}</ul>`,{cls:'lilac'}):''}`;
}
ACT.todoNav=el=>{ const n=+el.dataset.n; UI.todoDate=n?addDays(UI.todoDate||today(),n):null; render(); };

/* ----- matières, chapitres ----- */
const subjectFields=()=>[
  {n:'name',l:'Nom de l’UE',req:true},
  {n:'coef',l:'Coefficient (ou ECTS)',t:'number',half:true,min:0,max:60,step:'0.5'},{n:'examDate',l:'Date d’examen',t:'date',half:true,help:'Laisse vide si inconnue'},
  {n:'color',l:'Couleur',t:'color'},
  {n:'difficulty',l:'Difficulté',t:'scale',help:'1 facile · 5 très difficile',v:3},{n:'importance',l:'Importance',t:'scale',v:3},{n:'level',l:'Mon niveau actuel',t:'scale',help:'1 débutante · 5 à l’aise',v:3},
  {n:'target',l:'Objectif de note (/20)',t:'number',half:true,min:0,max:20,step:'0.5'},{n:'chapterCount',l:'Nombre de chapitres',t:'number',half:true,min:0,max:200},
  {n:'estHours',l:'Temps de travail estimé (heures)',t:'number',min:0,max:1000,help:'Sert de repère. Le planning s’appuie sur les notions et chapitres détaillés.'},
  {n:'examTypes',l:'Type(s) d’épreuve',t:'multi',o:EPREUVES}
];
function subjectModal(x){
  const isNew=!x;
  formModal(isNew?'Nouvelle matière':'Modifier la matière',subjectFields(),x||{color:COLORS[S.subjects.length%COLORS.length]},data=>{
    const oldDate=x?.examDate;
    closeModal(); commit(isNew?'Matière ajoutée':'Matière mise à jour',s=>{ if(isNew) s.subjects.push({id:uid(),...data}); else Object.assign(subjectOf(s,x.id),data); });
    if(S.planInfo&&!isNew&&data.examDate!==oldDate) proposeReplan('La date d’examen a changé.');
    return false;
  });
}
ACT.addSubject=()=>subjectModal(null);
ACT.editSubject=el=>subjectModal(subjectOf(S,el.dataset.id));
ACT.moveSubject=el=>commit('Ordre modifié',s=>{const i=s.subjects.findIndex(x=>x.id===el.dataset.id),j=i+ +el.dataset.n; if(j>=0&&j<s.subjects.length)[s.subjects[i],s.subjects[j]]=[s.subjects[j],s.subjects[i]];},{quiet:true});
ACT.delSubject=el=>{ const x=subjectOf(S,el.dataset.id); confirmBox('Supprimer la matière',`« ${x.name} », ses chapitres, ses notions et ses tâches à venir seront supprimés. Tes travaux à rendre sont conservés, sans matière. Ton historique de sessions et de tâches passées est conservé. Tu pourras annuler.`,'Supprimer',()=>commit('Matière supprimée',s=>{ const ids=new Set(s.notions.filter(n=>n.subjectId===x.id).map(n=>n.id)); s.subjects=s.subjects.filter(y=>y.id!==x.id); s.chapters=s.chapters.filter(c=>c.subjectId!==x.id); s.notions=s.notions.filter(n=>!ids.has(n.id)); for(const w of s.devoirs) if(w.subjectId===x.id) w.subjectId=''; s.tasks=s.tasks.filter(t=>t.subjectId!==x.id||t.date<today()||t.status==='faite'); })); };
function chapterModal(c){
  const isNew=!c.id;
  formModal(isNew?(c.parentId?'Nouveau sous-chapitre':'Nouveau chapitre'):'Modifier le chapitre',[{n:'title',l:'Titre',req:true},{n:'minutes',l:'Temps nécessaire (min)',t:'number',min:0,max:6000,help:'Utilisé par le planning tant que ce chapitre ne contient aucune notion.'},{n:'done',l:'Chapitre déjà travaillé (ne plus planifier)',t:'check'}],c,data=>{
    closeModal(); commit(isNew?'Chapitre ajouté':'Chapitre mis à jour',s=>{ if(isNew) s.chapters.push({id:uid(),subjectId:c.subjectId,parentId:c.parentId||null,...data}); else Object.assign(s.chapters.find(y=>y.id===c.id),data); }); return false;
  },{extra:isNew?'':`${S.chapters.some(k=>k.parentId===c.id)?'':btn('C’est un TD','chapterTo','ghost',`data-id="${c.id}" data-k="TD"`)+btn('C’est un TP','chapterTo','ghost',`data-id="${c.id}" data-k="TP"`)}${btn('Supprimer','delChapter','danger',`data-id="${c.id}"`)}`});
}
/* Les notions du chapitre changent de catégorie ; un chapitre sans notion devient lui-même un TD ou un TP */
function moveChapterTo(s,id,k){
  const c=s.chapters.find(x=>x.id===id); if(!c||s.chapters.some(x=>x.parentId===id)) return;
  const ns=s.notions.filter(n=>n.chapterId===id);
  if(ns.length) for(const n of ns){ n.kind_cat=k; n.chapterId=''; }
  else {
    const nid=uid();
    s.notions.push({id:nid,title:c.title,kind_cat:k,subjectId:c.subjectId,chapterId:'',status:c.done?'À consolider':'Non commencé',minutes:+c.minutes||MINUTES_DEFAUT[k],difficulty:3,importance:3,understanding:0,memory:0,reviewCount:0,step:0,progress:0});
    for(const t of s.tasks) if(t.chapterId===id){ t.notionId=nid; t.chapterId=null; }
    for(const x of s.sessions) if(x.chapterId===id){ x.notionId=nid; }
  }
  s.chapters=s.chapters.filter(x=>x.id!==id);
}
ACT.chapterTo=el=>{ const {id,k}=el.dataset; closeModal(); commit(`Rangé dans les ${k}`,s=>moveChapterTo(s,id,k)); proposeReplan(`Un élément est maintenant dans les ${k}.`); };
ACT.addChapter=el=>chapterModal({subjectId:el.dataset.s,parentId:el.dataset.p||null});
ACT.editChapter=el=>chapterModal(S.chapters.find(c=>c.id===el.dataset.id));
ACT.delChapter=el=>{ closeModal(); commit('Chapitre supprimé, ses notions sont conservées',s=>{ const ids=[el.dataset.id,...s.chapters.filter(c=>c.parentId===el.dataset.id).map(c=>c.id)]; s.chapters=s.chapters.filter(c=>!ids.includes(c.id)); for(const n of s.notions) if(ids.includes(n.chapterId)) n.chapterId=''; }); };
ACT.openSub=el=>{ UI.openSub=UI.openSub===el.dataset.id?null:el.dataset.id; render(); };
function categoryBlock(x,k,ns){
  if(k==='AF'){
    const a=ns.filter(n=>kindOf(n)==='AF');
    return `<section class="cat cat-af"><h3>À faire en autonomie <small>${a.length?`${a.filter(n=>n.status==='Maîtrisé').length}/${a.length} terminé(s)`:''}</small></h3>
  <p class="muted">Un travail pas encore fait, sans rendu (ex. un TP à préparer seule). Il entre dans ton planning, sans rappels de révision.</p>
  ${a.length?`<ul class="plain">${a.map(notionLine).join('')}</ul>`:''}
  <div class="row">${btn('+ Travail à faire','addNotion','sm',`data-s="${x.id}" data-k="AF"`)}${btn('+ Plusieurs','bulkNotions','sm ghost',`data-s="${x.id}" data-k="AF"`)}</div></section>`;
  }
  const l=ns.filter(n=>kindOf(n)===k), p=l.length?sum(l,n=>(+n.minutes||45)*STATUT_PCT[n.status])/sum(l,n=>+n.minutes||45)*100:null;
  return `<section class="cat"><h3>${k==='TD'?'Travaux dirigés (TD)':'Travaux pratiques (TP)'} <small>${l.length?`${l.length} · ${Math.round(p)} %`:''}</small></h3>
  <p class="muted">${k==='TD'?'Comprendre la correction, puis refaire le TD sans la regarder.':'Revoir la démarche et les résultats, puis savoir les expliquer. Pour un compte rendu, utilise « Travaux à rendre ».'}</p>
  ${l.length?`<ul class="plain">${l.map(notionLine).join('')}</ul>`:''}
  <div class="row">${btn('+ '+k,'addNotion','sm',`data-s="${x.id}" data-k="${k}"`)}${btn('+ Plusieurs '+k,'bulkNotions','sm ghost',`data-s="${x.id}" data-k="${k}"`)}</div></section>`;
}
const notionLine=n=>`<li>${btn(esc(n.title),'editNotion','link grow',`data-id="${n.id}"`)}<span class="tag s${STATUTS.indexOf(n.status)}">${statusLabel(n)}</span></li>`;
function viewMatieres(){
  const list=S.subjects.map((x,i)=>{
    const p=progressOf(x.id), open=UI.openSub===x.id, ns=S.notions.filter(n=>n.subjectId===x.id);
    const chap=(c,sub)=>`<div class="chapter ${sub?'sub':''}"><div class="row">${btn((c.done?'✓ ':'')+esc(c.title),'editChapter','link grow',`data-id="${c.id}"`)}${c.minutes?`<small>${dur(c.minutes)}</small>`:''}${sub?'':btn('+ Sous-chapitre','addChapter','sm ghost',`data-s="${x.id}" data-p="${c.id}"`)}${btn('+ Notion','addNotion','sm',`data-s="${x.id}" data-c="${c.id}"`)}</div><ul class="plain">${ns.filter(n=>n.chapterId===c.id&&kindOf(n)==='CM').map(notionLine).join('')}</ul>${S.chapters.filter(k=>k.parentId===c.id).map(k=>chap(k,true)).join('')}</div>`;
    return `<article class="card subject" style="--c:${esc(x.color)}"><div class="card-h"><h2>${dot(x.color)}${esc(x.name)}</h2><div class="row">${i?btn('↑','moveSubject','sm ghost',`data-id="${x.id}" data-n="-1" aria-label="Monter"`):''}${btn('Modifier','editSubject','sm',`data-id="${x.id}"`)}${btn('Supprimer','delSubject','sm ghost',`data-id="${x.id}"`)}</div></div>
    <div class="chips"><span class="chip">${x.examDate?`Examen le ${fmtDate(x.examDate,{day:'numeric',month:'long',year:'numeric'})}`:'Date d’examen à renseigner'}</span>${x.coef!==''&&x.coef!=null?`<span class="chip">Coef. ${esc(x.coef)}</span>`:''}${x.target!==''&&x.target!=null?`<span class="chip">Objectif ${esc(x.target)}/20</span>`:''}${(x.examTypes||[]).map(e=>`<span class="chip">${esc(e)}</span>`).join('')}</div>
    <p class="muted">Difficulté ${x.difficulty||'–'}/5 · Importance ${x.importance||'–'}/5 · Niveau ${x.level||'–'}/5 · ${x.chapterCount||S.chapters.filter(c=>c.subjectId===x.id&&!c.parentId).length} chapitre(s) · ${x.estHours?`${x.estHours} h estimées`:'durée non estimée'}</p>
    ${bar(p||0,x.color)}<p><b>${p==null?'—':Math.round(p)+' %'}</b> · ${ns.filter(n=>kindOf(n)==='CM').length} notion(s) de CM · ${ns.filter(n=>kindOf(n)==='TD').length} TD · ${ns.filter(n=>kindOf(n)==='TP').length} TP · ${ns.filter(n=>kindOf(n)==='AF'&&n.status!=='Maîtrisé').length} à faire</p>
    ${btn(open?'Masquer le contenu':'CM, TD et TP','openSub','ghost',`data-id="${x.id}" aria-expanded="${open}"`)}
    ${open?`<div class="tree"><section class="cat"><h3>Cours (CM)</h3>${S.chapters.filter(c=>c.subjectId===x.id&&!c.parentId).map(c=>chap(c,false)).join('')}${ns.some(n=>!n.chapterId&&kindOf(n)==='CM')?`<div class="chapter"><b>Sans chapitre</b><ul class="plain">${ns.filter(n=>!n.chapterId&&kindOf(n)==='CM').map(notionLine).join('')}</ul></div>`:''}<div class="row">${btn('+ Chapitre','addChapter','sm',`data-s="${x.id}"`)}${btn('+ Notion','addNotion','sm',`data-s="${x.id}"`)}${btn('+ Plusieurs notions','bulkNotions','sm ghost',`data-s="${x.id}"`)}</div></section>${categoryBlock(x,'TD',ns)}${categoryBlock(x,'TP',ns)}${categoryBlock(x,'AF',ns)}</div>`:''}</article>`;
  }).join('');
  return pageHead('Mes matières','Tes unités d’enseignement, à enrichir au fil du semestre.',btn('+ Matière','addSubject','primary'))+(list?`<div class="stack">${list}</div>`:empty('Ajoute ta première UE. Seul le nom est obligatoire, le reste peut attendre.',btn('+ Ajouter une matière','addSubject','primary')));
}

/* ----- notions ----- */
function notionFields(){ return [
  {n:'title',l:'Intitulé',req:true},
  {n:'kind_cat',l:'Catégorie',t:'select',o:CATEGORIES,v:'CM'},
  {n:'subjectId',l:'Matière',t:'select',half:true,req:true,o:S.subjects.map(x=>[x.id,x.name])},
  {n:'chapterId',l:'Chapitre',t:'select',half:true,o:[['','Sans chapitre'],...S.chapters.map(c=>[c.id,`${subName(c.subjectId)} · ${c.parentId?'↳ ':''}${c.title}`])]},
  {n:'status',l:'Statut',t:'select',half:true,o:STATUTS},{n:'minutes',l:'Temps nécessaire (min)',t:'number',half:true,min:5,max:3000,v:45,req:true},
  {n:'difficulty',l:'Difficulté',t:'scale',v:3},{n:'importance',l:'Importance pour l’examen',t:'scale',v:3},
  {n:'understanding',l:'Compréhension',t:'scale',min:0,help:'0 = pas encore'},{n:'memory',l:'Mémorisation',t:'scale',min:0},
  {n:'lastReview',l:'Dernière révision',t:'date',half:true},{n:'reviewCount',l:'Nombre de révisions',t:'number',half:true,min:0,max:999},
  {n:'nextReview',l:'Prochain rappel',t:'date',half:true},{n:'progress',l:'Avancement de l’étape (%)',t:'number',half:true,min:0,max:100},
  {n:'difficulties',l:'Mes difficultés',t:'textarea'},{n:'notes',l:'Notes personnelles',t:'textarea'},{n:'exercises',l:'Exercices et annales associés',t:'textarea'},
  {n:'replan',l:'Intégrer au planning après enregistrement',t:'check'}
];}
function notionModal(n,isNew){
  if(!S.subjects.length){ toast('Ajoute d’abord une matière.'); return subjectModal(null); }
  if(kindOf(n)==='AF') return todoWorkModal(n,isNew);
  const cat=kindOf(n), what=cat==='CM'?'notion':cat;
  formModal(isNew?(cat==='CM'?'Nouvelle notion':'Nouveau '+cat):(cat==='CM'?'Modifier la notion':'Modifier le '+cat),notionFields(),{...n,kind_cat:cat,replan:!!S.planInfo},data=>{
    const replan=data.replan; delete data.replan;
    if(data.status==='À revoir'&&!data.nextReview) data.nextReview=today();
    if(data.kind_cat==='AF'){ data.nextReview=''; if(!STATUTS_AF.some(x=>x[0]===data.status)) data.status='Non commencé'; }
    const c=S.chapters.find(c=>c.id===data.chapterId); if(c&&c.subjectId!==data.subjectId) data.chapterId='';
    for(const k of ['reviewCount','progress']) data[k]=+data[k]||0;
    closeModal(); commit(isNew?'Notion ajoutée':'Notion mise à jour',s=>{ if(isNew) s.notions.push({id:n.id,step:0,...data}); else { const x=notionOf(s,n.id); if(x.status!==data.status) x.progress=0; Object.assign(x,data); } if(replan) applyPlan(s,generatePlan(s)); },{quiet:false});
    if(replan) toast('Notion enregistrée et planning mis à jour.',true);
    return false;
  },{extra:isNew?'':`${btn('▶ Travailler','startNotion','ghost',`data-id="${n.id}"`)}${btn('Supprimer','delNotion','danger',`data-id="${n.id}"`)}`});
}
function todoWorkModal(n,isNew){
  const status=n.status==='Maîtrisé'||n.status==='En cours d’apprentissage'?n.status:'Non commencé';
  formModal(isNew?'Nouveau travail à faire':'Modifier le travail à faire',[
    {n:'title',l:'Ce que je dois faire',req:true,ph:'Ex. : TP d’alignement de séquences'},
    {n:'subjectId',l:'Matière',t:'select',half:true,req:true,o:S.subjects.map(x=>[x.id,x.name])},
    {n:'status',l:'Où j’en suis',t:'select',half:true,o:STATUTS_AF},
    {n:'minutes',l:'Temps nécessaire (min)',t:'number',half:true,min:5,max:3000,req:true},
    {n:'progress',l:'Déjà fait (%)',t:'number',half:true,min:0,max:100},
    {n:'importance',l:'Importance',t:'scale'},
    {n:'notes',l:'Notes',t:'textarea'},
    {n:'replan',l:'Intégrer au planning après enregistrement',t:'check'}
  ],{...n,status,replan:isNew||!!S.planInfo},data=>{
    const replan=data.replan; delete data.replan; data.progress=data.status==='Maîtrisé'?100:+data.progress||0;
    if(data.status!=='Maîtrisé'&&data.progress>=100) data.status='Maîtrisé';
    if(n.status==='Maîtrisé'&&data.status!=='Maîtrisé'&&data.progress>=100){ data.progress=0; }
    closeModal(); commit(isNew?'Travail ajouté':'Travail mis à jour',s=>{
      if(isNew) s.notions.push({id:n.id,kind_cat:'AF',chapterId:'',difficulty:3,understanding:0,memory:0,reviewCount:0,step:0,nextReview:'',...data});
      else Object.assign(notionOf(s,n.id),data,{kind_cat:'AF',nextReview:''});
      // terminé : les créneaux à venir sont libérés, l'historique reste
      if(data.status==='Maîtrisé') s.tasks=s.tasks.filter(t=>t.notionId!==n.id||t.date<today()||t.status!=='à faire');
      if(replan) applyPlan(s,generatePlan(s));
    });
    if(replan) toast('Enregistré et planning mis à jour.',true);
    return false;
  },{extra:isNew?'':`${btn('▶ Travailler','startNotion','ghost',`data-id="${n.id}"`)}${btn('Supprimer','delNotion','danger',`data-id="${n.id}"`)}`});
}
ACT.addNotion=el=>{ const k=el.dataset.k||'CM'; notionModal({id:uid(),kind_cat:k,subjectId:el.dataset.s||S.subjects[0]?.id,chapterId:el.dataset.c||'',status:'Non commencé',minutes:MINUTES_DEFAUT[k],difficulty:3,importance:3},true); };
ACT.editNotion=el=>{ const n=notionOf(S,el.dataset.id); if(n) notionModal(n,false); };
ACT.delNotion=el=>{ closeModal(); commit('Notion supprimée',s=>{ s.notions=s.notions.filter(n=>n.id!==el.dataset.id); s.tasks=s.tasks.filter(t=>t.notionId!==el.dataset.id||t.date<today()||t.status!=='à faire'); }); };
ACT.bulkNotions=el=>{
  if(!S.subjects.length) return toast('Ajoute d’abord une matière.');
  const k=el.dataset.k||'CM';
  formModal(k==='CM'?'Ajouter plusieurs notions':k==='AF'?'Ajouter plusieurs travaux à faire':`Ajouter plusieurs ${k}`,[{n:'subjectId',l:'Matière',t:'select',o:S.subjects.map(x=>[x.id,x.name])},{n:'kind_cat',l:'Catégorie',t:'select',o:CATEGORIES},{n:'lines',l:'Un élément par ligne',t:'textarea',rows:8,req:true,ph:k==='CM'?'Une notion par ligne':k==='AF'?'Un travail par ligne':`${k} 1\n${k} 2\n${k} 3`},{n:'minutes',l:'Temps par élément (min)',t:'number',min:5,max:600,req:true},{n:'replan',l:'Intégrer au planning',t:'check',v:!!S.planInfo}],{subjectId:el.dataset.s||UI.notionFilter.subject||S.subjects[0].id,kind_cat:k,minutes:MINUTES_DEFAUT[k]},v=>{
    const titles=v.lines.split('\n').map(x=>x.trim()).filter(Boolean);
    closeModal(); commit(`${titles.length} élément(s) ajouté(s)`,s=>{ for(const title of titles) s.notions.push({id:uid(),title,kind_cat:v.kind_cat,subjectId:v.subjectId,chapterId:'',status:'Non commencé',minutes:v.minutes,difficulty:3,importance:3,understanding:0,memory:0,reviewCount:0,step:0,progress:0}); if(v.replan) applyPlan(s,generatePlan(s)); }); return false;
  });
};
function notionCards(){
  const f=UI.notionFilter, q=norm(f.q);
  const list=S.notions.filter(n=>(!f.cat||kindOf(n)===f.cat)&&(!f.subject||n.subjectId===f.subject)&&(!f.status||n.status===f.status)&&(!q||norm(n.title+' '+(n.notes||'')).includes(q))).sort((a,b)=>priorityScore(S,b,today())-priorityScore(S,a,today()));
  if(!list.length) return empty(S.notions.length?'Aucune notion ne correspond à ces filtres.':'Aucune notion pour l’instant.');
  return `<div class="grid-cards">${list.map(n=>kindOf(n)==='AF'?`<article class="card notion" style="--c:${esc(subColor(n.subjectId))}"><p class="meta">${dot(subColor(n.subjectId))}${esc(subName(n.subjectId))} <span class="tag">À faire</span></p><h3>${esc(n.title)}</h3><p><span class="tag">${statusLabel(n)}</span></p><p class="muted">${dur(n.minutes)}${n.progress&&n.status!=='Maîtrisé'?` · ${Math.round(n.progress)} % fait`:''}</p><div class="row">${btn('Modifier','editNotion','sm',`data-id="${n.id}"`)}${n.status==='Maîtrisé'?'':btn('▶ Travailler','startNotion','sm ghost',`data-id="${n.id}"`)}</div></article>`:`<article class="card notion" style="--c:${esc(subColor(n.subjectId))}"><p class="meta">${dot(subColor(n.subjectId))}${esc(subName(n.subjectId))} <span class="tag">${kindOf(n)}</span></p><h3>${esc(n.title)}</h3><p><span class="tag s${STATUTS.indexOf(n.status)}">${n.status}</span></p><p class="muted">${dur(n.minutes)} · difficulté ${n.difficulty||'–'}/5 · importance ${n.importance||'–'}/5<br>Compréhension ${n.understanding??'–'}/5 · mémorisation ${n.memory??'–'}/5<br>${n.reviewCount||0} révision(s)${n.lastReview?` · dernière le ${fmtShort(n.lastReview)}`:''}${n.nextReview?` · rappel le ${fmtShort(n.nextReview)}`:''}</p>${n.difficulties?`<p class="note">${esc(n.difficulties)}</p>`:''}<div class="row">${btn('Modifier','editNotion','sm',`data-id="${n.id}"`)}${btn('▶ Travailler','startNotion','sm ghost',`data-id="${n.id}"`)}</div></article>`).join('')}</div>`;
}
ACT.notionCat=el=>{ UI.notionFilter.cat=el.dataset.v; render(); };
function viewNotions(){
  const f=UI.notionFilter;
  return pageHead('Notions, TD, TP et à faire',`${S.notions.length} élément(s), classés par priorité.`,btn('+ Notion','addNotion','primary')+btn('+ Plusieurs','bulkNotions','ghost'))+
  `${tabs([['','Tout'],...CATEGORIES],f.cat||'','notionCat')}<div class="filters"><input type="search" id="nq" placeholder="Rechercher…" value="${esc(f.q)}" data-input="nq" aria-label="Rechercher"><select id="nsub" data-change="nsub" aria-label="Matière">${opt([['','Toutes les matières'],...S.subjects.map(x=>[x.id,x.name])],f.subject)}</select><select id="nstat" data-change="nstat" aria-label="Statut">${opt([['','Tous les statuts'],...STATUTS],f.status)}</select></div><div id="nlist">${notionCards()}</div>`;
}

/* ===== PLANNING, CALENDRIER, ÉVÉNEMENTS, GÉNÉRATEUR ===== */
function applyPlan(s,res){
  s.tasks=res.tasks; s.planInfo=res.info;
}
/* Aperçu avant application : tâches automatiques + déplacement des tâches perso en conflit */
function previewPlan(opts,reason=''){
  const sim=JSON.parse(JSON.stringify(S)), res=generatePlan(sim,opts);
  sim.tasks=res.tasks;
  const moves=[];
  for(const t of conflictsOf(sim)){ const pos=findSlot(sim,t,t.date); if(pos){ moves.push({t:{...t},pos}); Object.assign(sim.tasks.find(x=>x.id===t.id),pos,{locked:true}); } else moves.push({t:{...t},pos:null}); }
  res.tasks=sim.tasks;
  const key=t=>`${t.date} ${t.start} ${t.title} ${t.minutes}`;
  const before=new Set(res.removed.map(key)), after=new Set(res.added.map(key));
  const added=res.added.filter(t=>!before.has(key(t))).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  const gone=res.removed.filter(t=>!after.has(key(t)));
  const li=(t,sign)=>`<li><b>${sign}</b> ${fmtShort(t.date)} ${t.start||''} · ${esc(t.title)} <small>(${dur(t.minutes)})</small></li>`;
  const body=`${reason?`<p>${esc(reason)}</p>`:''}<p><b>${added.length}</b> créneau(x) nouveau(x), <b>${gone.length}</b> retiré(s). Les tâches terminées, personnelles ou modifiées à la main et ton historique sont conservés.</p>
  ${res.info.warnings.length?`<div class="note"><ul>${res.info.warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></div>`:''}
  ${moves.length?`<h3>Tâches personnelles en conflit</h3><ul>${moves.map(m=>`<li>${esc(m.t.title)} : ${m.pos?`déplacée au ${fmtShort(m.pos.date)} à ${m.pos.start}`:'aucun créneau libre, à traiter à la main'}</li>`).join('')}</ul>`:''}
  ${gone.length?`<details><summary>Créneaux retirés</summary><ul class="diff">${gone.slice(0,40).map(t=>li(t,'−')).join('')}</ul></details>`:''}
  ${added.length?`<details open><summary>Nouveaux créneaux${added.length>25?' (25 premiers)':''}</summary><ul class="diff">${added.slice(0,25).map(t=>li(t,'+')).join('')}</ul></details>`:''}`;
  openModal('Aperçu du planning',body,{submit:'Appliquer',cancel:'Annuler',onSubmit:()=>{ closeModal(); commit('Planning mis à jour',s=>applyPlan(s,res)); return false; }});
}
function proposeReplan(reason){ if(S.planInfo) previewPlan({},reason+' Voici la redistribution proposée.'); }

ACT.generate=()=>{
  if(!S.subjects.length&&!S.devoirs.length) return toast('Ajoute d’abord une matière ou un travail à rendre.');
  const d=today();
  formModal('Générer mon planning',[
    {n:'rhythm',l:'Rythme',t:'select',o:Object.entries(RYTHMES).map(([k,v])=>[k,v.label])},
    {n:'scope',l:'Quelle partie régénérer ?',t:'select',o:[['all','Tout, jusqu’au dernier examen'],['day','Une seule journée'],['week','7 jours à partir de la date']]},
    {n:'from',l:'À partir du',t:'date',req:true},
    {n:'subjectId',l:'Matière concernée',t:'select',o:[['','Toutes les matières'],...S.subjects.map(x=>[x.id,x.name])]}
  ],{rhythm:S.settings.rhythm,scope:'all',from:d},v=>{
    const from=v.from<d?d:v.from;
    const o={from,rhythm:v.rhythm,subjectId:v.subjectId||undefined,to:v.scope==='day'?from:v.scope==='week'?addDays(from,6):undefined};
    S.settings.rhythm=v.rhythm; persist(); previewPlan(o); return false;
  },{submit:'Voir l’aperçu'});
};
function planSummary(){
  const p=S.planInfo;
  if(!p) return card('Générateur de planning',`<p>Il répartit tes notions entre aujourd’hui et ton dernier examen, autour de tes événements, avec des pauses et une marge de sécurité.</p>${btn('Générer mon planning','generate','primary')}`,{cls:'blush'});
  const rows=p.bySub.map(b=>`<tr><td>${esc(b.name)}</td><td>${dur(b.need)}</td><td>${dur(b.planned)}</td><td>${p.planned?Math.round(b.planned/p.planned*100):0} %</td><td>${b.missing?`<span class="tag p1">${dur(b.missing)} non placées</span>`:b.empty?'à détailler':'✓'}</td></tr>`).join('');
  return card('Synthèse du planning',`<div class="kpis"><div><b>${dur(p.need)}</b><span>d’apprentissage nécessaire</span></div>${p.worksNeed?`<div><b>${dur(p.worksNeed)}</b><span>pour les travaux à rendre</span></div>`:''}<div><b>${dur(p.available)}</b><span>de révision disponible</span></div><div><b>${dur(p.perWeek)}</b><span>par semaine en moyenne</span></div><div><b>${dur(p.perDay)}</b><span>par jour travaillé</span></div></div>
  <p class="muted">Du ${fmtShort(p.from)} au ${fmtDate(p.to,{day:'numeric',month:'long',year:'numeric'})} · ${RYTHMES[p.rhythm].label}. ${p.horizon.provisoire?'<b>Horizon provisoire (fin janvier 2027 ou dernier examen connu s’il est plus tardif) : toutes les dates d’examen ne sont pas renseignées.</b>':''} Les ${dur(p.planned)} placées incluent les rappels et entraînements. Chiffres calculés le ${new Date(p.at).toLocaleDateString('fr-FR',{timeZone:TZ})}.</p>
  ${p.warnings.length?`<div class="note"><b>Points d’attention</b><ul>${p.warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></div>`:'<p class="ok">✓ Toutes les notions saisies trouvent leur place.</p>'}
  <div class="scroll"><table><thead><tr><th>Matière</th><th>Besoin</th><th>Placé</th><th>Part</th><th>État</th></tr></thead><tbody>${rows}</tbody></table></div>
  ${p.priorities.length?`<details open><summary>Priorisation proposée</summary><p><b>À garder en premier :</b></p><ol>${p.keepFirst.map(x=>`<li>${esc(x.title)} <small>(${esc(x.sub)})</small></li>`).join('')}</ol><p><b>Non placées, à alléger ou à ajouter si du temps se libère :</b></p><ul>${p.priorities.map(x=>`<li>${esc(x.title)} <small>(${esc(x.sub)}, ${dur(x.min)})</small></li>`).join('')}</ul></details>`:''}
  <div class="row">${btn('Régénérer (tout ou partie)','generate','primary')}</div>`);
}
function dayItems(d){
  return [...eventsOn(S,d).map(e=>({k:e.s,html:`<li class="slot ev"><span class="h">${e.allDay?'Journée':`${toHM(e.s)}<br>${e.e>=1440?'24:00':toHM(e.e)}`}</span><button type="button" data-act="editEvent" data-id="${e.id}" data-d="${e.occ}"><b>${esc(e.title||e.type)}</b><small>${esc(e.type)} · ${RECUR[e.recur||'none']} · ${e.flex||'Fixe'}${e.suite?' · suite de la veille':''}</small></button></li>`})),
   ...tasksOn(d).map(t=>({k:t.start?toMin(t.start):1500,html:`<li class="slot tk ${t.status==='faite'?'done':''}" style="--c:${esc(subColor(t.subjectId))}"><span class="h">${t.start?`${t.start}<br>${toHM(toMin(t.start)+ +t.minutes)}`:'libre'}</span><button type="button" data-act="editTask" data-id="${t.id}"><b>${t.status==='faite'?'♥ ':''}${esc(t.title)}</b><small>${esc(subName(t.subjectId))} · ${dur(t.minutes)}</small></button></li>`}))].sort((a,b)=>a.k-b.k);
}
const examsOn=d=>S.subjects.filter(x=>x.examDate===d);
const dueOn=d=>S.devoirs.filter(w=>w.due===d);
const examBadges=d=>examsOn(d).map(x=>`<p class="exam">★ Examen : ${esc(x.name)}</p>`).join('')+dueOn(d).map(w=>`<button type="button" class="due ${w.status==='Rendu'?'sent':''}" data-act="editDevoir" data-id="${w.id}">${w.status==='Rendu'?'✓ Rendu':'📎 À rendre'}${w.dueTime&&w.status!=='Rendu'?' avant '+w.dueTime:''} : ${esc(w.title)}</button>`).join('');
function viewDayBlock(d){
  const items=dayItems(d), conf=conflictsOf(S,tasksOn(d),d<today()?'9999':d);
  return `${examBadges(d)}${conf.length?`<p class="note">${conf.length} tâche(s) chevauchent un événement. ${btn('Redistribuer','replanConflicts','sm')}</p>`:''}${items.length?`<ul class="timeline">${items.map(i=>i.html).join('')}</ul>`:empty('Journée libre.')}`;
}
ACT.replanConflicts=()=>previewPlan({},'Certaines révisions chevauchent un événement.');
function viewPlanning(){
  const v=UI.planView, d=UI.planDate||today();
  let body='', label='';
  if(v==='jour'){ label=fmtDate(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'}); body=card('',viewDayBlock(d)+`<p class="muted">Capacité de révision visée ce jour : ${dur(dayCapacity(S,d))} · prévu : ${dur(sum(tasksOn(d),t=>t.minutes))}${S.adjust[d]?' · journée allégée':''}</p><div class="row">${btn('+ Tâche','addTask','sm',`data-d="${d}"`)}${btn('+ Événement','addEvent','sm',`data-d="${d}"`)}${S.adjust[d]?btn('Retirer l’allègement','unlight','sm ghost',`data-d="${d}"`):''}</div>`); }
  if(v==='semaine'){ const w=weekStart(d); label=`Semaine du ${fmtDate(w,{day:'numeric',month:'long'})}`; body=`<div class="week">${Array.from({length:7},(_,i)=>{const x=addDays(w,i), it=dayItems(x);return `<section class="card day ${x===today()?'today':''}"><button type="button" class="day-h" data-act="openDay" data-d="${x}">${fmtDate(x,{weekday:'short',day:'numeric'})}<small>${dur(sum(tasksOn(x),t=>t.minutes))}</small></button>${examBadges(x)}${it.length?`<ul class="timeline mini">${it.map(i=>i.html).join('')}</ul>`:'<p class="muted">Libre</p>'}</section>`}).join('')}</div>`; }
  if(v==='mois'){ const first=d.slice(0,8)+'01', start=weekStart(first); label=fmtDate(first,{month:'long',year:'numeric'}); body=card('',`<div class="month">${['lun','mar','mer','jeu','ven','sam','dim'].map(x=>`<b>${x}</b>`).join('')}${Array.from({length:42},(_,i)=>{const x=addDays(start,i), ev=eventsOn(S,x).filter(e=>e.type!=='Sommeil'&&!e.suite), m=sum(tasksOn(x),t=>t.minutes), ex=examsOn(x), dv=dueOn(x).filter(w=>w.status!=='Rendu');return `<button type="button" data-act="openDay" data-d="${x}" class="${x.slice(0,7)!==first.slice(0,7)?'out':''} ${x===today()?'today':''} ${ex.length?'has-exam':''}" aria-label="${fmtDate(x)} : ${ev.length} événement(s), ${dur(m)} de révision${ex.length?', examen':''}${dv.length?`, ${dv.length} travail(aux) à rendre`:''}"><span>${+x.slice(8)}</span>${ex.length?'<em>★</em>':''}${dv.length?'<s>📎</s>':''}<i>${ev.slice(0,3).map(()=>'<u></u>').join('')}</i>${m?`<small>${(m/60).toFixed(1).replace('.',',')} h</small>`:''}</button>`}).join('')}</div>${legend([['Événements','#B79AD6'],['Examen ★','#D97A9B'],['📎 Travail à rendre','#D9A98F']])}`); }
  if(v==='global'){ const hz=horizonOf(S,today()); label=`Jusqu’au ${fmtDate(hz.date,{day:'numeric',month:'long',year:'numeric'})}${hz.provisoire?' (provisoire)':''}`; let rows='', max=1; const weeks=[]; for(let w=weekStart(today());w<=hz.date;w=addDays(w,7)){ const days=Array.from({length:7},(_,i)=>addDays(w,i)); const m=sum(days,x=>sum(tasksOn(x),t=>t.minutes)); max=Math.max(max,m); weeks.push({w,days,m}); }
    rows=weeks.map(k=>`<li><button type="button" data-act="openWeek" data-d="${k.w}"><b>${fmtShort(k.w)}</b>${bar(k.m/max*100)}<span>${dur(k.m)}</span></button>${k.days.flatMap(x=>examsOn(x).map(e=>`<p class="exam">★ ${fmtShort(x)} · ${esc(e.name)}</p>`)).join('')}${k.days.flatMap(x=>dueOn(x).filter(w=>w.status!=='Rendu').map(w=>`<p class="due">📎 ${fmtShort(x)} · ${esc(w.title)}</p>`)).join('')}</li>`).join(''); body=card('Révisions prévues par semaine',`<ul class="global">${rows}</ul>`); }
  const step=v==='jour'?1:v==='semaine'?7:30;
  return pageHead('Mon planning',label,btn('+ Événement','addEvent','primary')+btn('Week-ends travaillés','addWeekend','ghost')+btn(S.planInfo?'Régénérer':'Générer','generate','ghost'))+
  tabs([['jour','Jour'],['semaine','Semaine'],['mois','Mois'],['global','Global']],v,'planView')+
  (v!=='global'?`<div class="datenav">${btn('‹','planNav','ghost',`data-n="-${step}" aria-label="Précédent"`)}<input type="date" id="planDate" value="${d}" data-change="planDate" aria-label="Date">${btn('›','planNav','ghost',`data-n="${step}" aria-label="Suivant"`)}${btn('Aujourd’hui','planNav','sm','data-n="0"')}</div>`:'')+body+planSummary()+
  card('Exporter',`<div class="row">${btn('Planning en PDF (30 jours)','exportPDF','ghost')}${btn('Planning imprimable','exportPrint','ghost')}${btn('Événements au format calendrier (ICS)','exportICS','ghost')}</div>`);
}
ACT.planView=el=>{UI.planView=el.dataset.v;render();};
ACT.planNav=el=>{ const n=+el.dataset.n; let d=UI.planDate||today(); if(!n) d=today(); else if(Math.abs(n)===30){ const x=toUTC(d.slice(0,8)+'01'); x.setUTCMonth(x.getUTCMonth()+Math.sign(n)); d=iso(x);} else d=addDays(d,n); UI.planDate=d; render(); };
ACT.openDay=el=>{UI.planView='jour';UI.planDate=el.dataset.d;render();};
ACT.openWeek=el=>{UI.planView='semaine';UI.planDate=el.dataset.d;render();};
ACT.unlight=el=>{ commit('Allègement retiré',s=>delete s.adjust[el.dataset.d]); proposeReplan('La journée retrouve sa capacité habituelle.'); };

const eventFields=()=>[
  {n:'type',l:'Type',t:'select',half:true,o:TYPES_EV},{n:'title',l:'Titre (facultatif)',half:true},
  {n:'date',l:'Date (ou première date)',t:'date',req:true,half:true},{n:'recur',l:'Répétition',t:'select',half:true,o:Object.entries(RECUR)},
  {n:'start',l:'Début',t:'time',half:true},{n:'end',l:'Fin',t:'time',half:true,help:'Fin avant début = passe minuit'},
  {n:'allDay',l:'Toute la journée',t:'check'},
  {n:'endDate',l:'Dernier jour (plage ponctuelle, ex. vacances)',t:'date',half:true},{n:'until',l:'Fin de la répétition',t:'date',half:true},
  {n:'flex',l:'Flexibilité',t:'select',o:FLEX,help:'Le planning évite tous les événements, quelle que soit leur flexibilité.'}
];
function saveEventCheck(v){
  if(!v.allDay&&(!v.start||!v.end)) return 'Indique une heure de début et de fin, ou coche « Toute la journée ».';
  if(!v.allDay&&v.start===v.end) return 'Les heures de début et de fin sont identiques.';
  if(v.endDate&&v.endDate<v.date) return 'Le dernier jour précède la première date.';
  return null;
}
function afterEventChange(){
  if(S.planInfo) previewPlan({},'Ton agenda a changé. Tes obligations restent en place, seules les révisions bougent.');
}
function eventModal(ev,isNew,occ){
  const recurring=!isNew&&ev.recur&&ev.recur!=='none';
  const extra=isNew?'':(recurring?`${btn('Modifier seulement cette date','editOcc','ghost',`data-id="${ev.id}" data-d="${occ}"`)}${btn('Retirer cette date','skipOcc','ghost',`data-id="${ev.id}" data-d="${occ}"`)}`:'')+btn(recurring?'Supprimer la série':'Supprimer','delEvent','danger',`data-id="${ev.id}"`);
  formModal(isNew?'Nouvel événement':(recurring?'Modifier toute la série':'Modifier l’événement'),eventFields(),ev,v=>{
    const err=saveEventCheck(v); if(err) return err;
    closeModal(); commit(isNew?'Événement ajouté':'Événement modifié',s=>{ if(isNew) s.events.push({...ev,...v}); else Object.assign(s.events.find(e=>e.id===ev.id),v); });
    afterEventChange(); return false;
  },{extra});
}
ACT.addEvent=el=>eventModal({id:uid(),type:'Rendez-vous',date:el?.dataset.d||(currentView()==='planning'?UI.planDate:null)||today(),start:'14:00',end:'15:00',recur:'none',flex:'Fixe',except:[]},true);
ACT.editEvent=el=>{ const e=S.events.find(x=>x.id===el.dataset.id); if(e) eventModal(e,false,el.dataset.d); };
ACT.delEvent=el=>{ closeModal(); commit('Événement supprimé',s=>s.events=s.events.filter(e=>e.id!==el.dataset.id)); afterEventChange(); };
ACT.skipOcc=el=>{ closeModal(); commit('Date retirée de la série',s=>{const e=s.events.find(e=>e.id===el.dataset.id);(e.except??=[]).push(el.dataset.d);}); afterEventChange(); };
ACT.editOcc=el=>{
  const e=S.events.find(e=>e.id===el.dataset.id), d=el.dataset.d;
  formModal(`Modifier la date du ${fmtShort(d)}`,eventFields().filter(f=>!['recur','until','endDate'].includes(f.n)),{...e,date:d},v=>{
    const err=saveEventCheck(v); if(err) return err;
    closeModal(); commit('Cette date a été modifiée',s=>{ const o=s.events.find(x=>x.id===e.id);(o.except??=[]).push(d); s.events.push({...o,...v,id:uid(),recur:'none',except:[],until:'',endDate:''}); }); afterEventChange(); return false;
  });
};
function weekendEvents(v){
  const base={type:'Travail salarié',title:v.title||'Travail',start:v.start,end:v.end,recur:v.freq,until:v.until,flex:'Fixe',allDay:false,except:[]};
  return v.days.map(k=>({...base,id:uid(),date:k==='sam'?v.sat:addDays(v.sat,1)}));
}
const weekendFields=()=>[
  {n:'sat',l:'Samedi du premier week-end travaillé',t:'date',req:true},
  {n:'days',l:'Jours travaillés',t:'multi',o:[['sam','Samedi'],['dim','Dimanche']]},
  {n:'start',l:'Début',t:'time',half:true,req:true},{n:'end',l:'Fin',t:'time',half:true,req:true},
  {n:'freq',l:'Fréquence',t:'select',o:[['biweekly','Un week-end sur deux'],['weekly','Chaque week-end'],['none','Ce week-end seulement']]},
  {n:'until',l:'Jusqu’au (facultatif)',t:'date',half:true},{n:'title',l:'Titre',half:true,ph:'Travail'}
];
ACT.addWeekend=()=>formModal('Mes week-ends travaillés',weekendFields(),{days:['sam','dim'],freq:'biweekly'},v=>{
  if(dow(v.sat)!==6) return 'La première date doit être un samedi.';
  if(!v.days.length) return 'Coche au moins un jour.';
  closeModal(); commit('Week-ends ajoutés. Chaque date reste modifiable dans le calendrier.',s=>s.events.push(...weekendEvents(v))); afterEventChange(); return false;
});

/* ===== CHRONOMÈTRE, HUMEUR, JOURNAL, BILAN ===== */
const MODES={libre:{l:'Libre',w:0,b:0},p25:{l:'Pomodoro 25/5',w:25,b:5},p50:{l:'Pomodoro 50/10',w:50,b:10},perso:{l:'Personnalisé',w:40,b:8}};
/* Tout est calculé à partir d'horodatages : l'arrière-plan et la fermeture n'ont aucun effet */
function timerCalc(t,now=Date.now()){
  const elapsed=(t.acc||0)+(t.since?now-t.since:0);
  if(!t.w) return {elapsed,worked:elapsed,phase:'travail',left:null};
  const w=t.w*6e4,b=t.b*6e4,c=w+b,k=Math.floor(elapsed/c),r=elapsed%c;
  return {elapsed,worked:k*w+Math.min(r,w),phase:r<w?'travail':'pause',left:r<w?w-r:c-r,cycle:k+1};
}
const clock=ms=>{const s=Math.floor(ms/1000),h=Math.floor(s/3600);return (h?h+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60);};
function startTimer(pre){
  if(S.timer){ location.hash='chrono'; render(); return toast('Une session est déjà en cours.'); }
  UI.chrono={...UI.chrono,...pre}; closeModal(); go('chrono');
}
ACT.startTask=el=>{ const t=S.tasks.find(x=>x.id===el.dataset.id); startTimer({subjectId:t.subjectId||'',notionId:t.notionId||'',devoirId:t.devoirId||'',taskId:t.id,method:t.method}); };
ACT.startNotion=el=>{ const n=notionOf(S,el.dataset.id); startTimer({subjectId:n.subjectId,notionId:n.id,devoirId:'',taskId:'',method:kindOf(n)==='AF'?'Faire en autonomie':'Active recall'}); };
ACT.startDevoir=el=>{ const w=devoirOf(S,el.dataset.id); startTimer({subjectId:w.subjectId||'',notionId:'',devoirId:w.id,taskId:'',method:'Travail à rendre'}); };
function viewChrono(){
  const t=S.timer;
  let top;
  if(t){
    const c=timerCalc(t);
    top=card('',`<div class="timer ${c.phase}"><p class="meta">${dot(subColor(t.subjectId))}${esc(subName(t.subjectId))}${t.notionId?' · '+esc(notionOf(S,t.notionId)?.title||''):''}${t.devoirId?' · 📎 '+esc(devoirOf(S,t.devoirId)?.title||''):''}</p><p id="tphase" class="phase"></p><p id="tclock" class="clock" role="timer">00:00</p><p id="tworked" class="muted"></p><p class="muted">${esc(t.method)} · ${MODES[t.mode].l}${t.w?` (${t.w}/${t.b})`:''}</p><div class="row center">${t.since?btn('⏸ Pause','tPause','primary big'):btn('▶ Reprendre','tResume','primary big')}${btn('✓ Terminer','tStop','big')}${btn('Abandonner','tCancel','ghost')}</div><p class="muted">Le temps reste juste même si l’écran s’éteint ou si tu quittes l’application. Aucune alarme ne sonne en arrière-plan.</p></div>`,{cls:'blush'});
  } else {
    const p=UI.chrono||(UI.chrono={mode:'p25',w:40,b:8});
    top=card('Nouvelle session',`<div class="fgrid">
    <div>${field({n:'csub',l:'Matière',t:'select',o:[['','Sans matière'],...S.subjects.map(x=>[x.id,x.name])]},{csub:p.subjectId})}</div>
    <div>${field({n:'cnot',l:'Notion, TD ou TP',t:'select',o:[['','Aucune'],...S.notions.filter(n=>!p.subjectId||n.subjectId===p.subjectId).map(n=>[n.id,withKind(kindOf(n),n.title)])]},{cnot:p.notionId})}</div>
    <div>${field({n:'cdev',l:'Travail à rendre',t:'select',o:[['','Aucun'],...S.devoirs.filter(w=>w.status!=='Rendu').map(w=>[w.id,w.title])]},{cdev:p.devoirId})}</div>
    <div>${field({n:'cmet',l:'Méthode',t:'select',o:METHODES},{cmet:p.method||'Active recall'})}</div>
    <div>${field({n:'ctask',l:'Tâche du jour liée',t:'select',o:[['','Aucune'],...tasksOn(today()).filter(t=>t.status!=='faite').map(t=>[t.id,t.title])]},{ctask:p.taskId})}</div></div>
    ${tabs(Object.entries(MODES).map(([k,m])=>[k,m.l]),p.mode||'p25','tMode')}
    ${p.mode==='perso'?`<div class="fgrid"><div>${field({n:'cw',l:'Travail (min)',t:'number',min:1,max:180},{cw:p.w})}</div><div>${field({n:'cb',l:'Pause (min)',t:'number',min:0,max:60},{cb:p.b})}</div></div>`:''}
    <div class="row center">${btn('▶ Démarrer','tStart','primary big')}</div>`,{cls:'blush'});
  }
  const recent=[...S.sessions].sort((a,b)=>(b.date+b.id).localeCompare(a.date+a.id)).slice(0,12);
  return pageHead('Chronomètre','Le temps passé et le travail accompli sont notés séparément.',btn('+ Session oubliée','manualSession','ghost'))+top+
   card('Dernières sessions',recent.length?`<ul class="plain">${recent.map(x=>`<li>${dot(subColor(x.subjectId))}<button type="button" class="link grow" data-act="editSession" data-id="${x.id}">${fmtShort(x.date)} · ${esc(notionOf(S,x.notionId)?.title||devoirOf(S,x.devoirId)?.title||subName(x.subjectId))}${x.done?`<small> · ${esc(x.done)}</small>`:''}</button><b>${dur(x.minutes)}</b></li>`).join('')}</ul>`:empty('Ta première session apparaîtra ici.'));
}
function chronoRead(){
  const p=UI.chrono; if(!$('#f_csub')) return p;
  Object.assign(p,{subjectId:$('#f_csub').value,notionId:$('#f_cnot').value,method:$('#f_cmet').value,taskId:$('#f_ctask').value,devoirId:$('#f_cdev').value});
  if($('#f_cw')){ p.w=clamp(+$('#f_cw').value||40,1,180); p.b=clamp(+$('#f_cb').value||0,0,60); }
  return p;
}
ACT.tMode=el=>{chronoRead().mode=el.dataset.v;render();};
ACT.tStart=()=>{
  const p={...chronoRead()}, m=MODES[p.mode||'p25'];
  const task=S.tasks.find(t=>t.id===p.taskId); if(task){ p.subjectId=p.subjectId||task.subjectId; p.notionId=p.notionId||task.notionId; p.devoirId=task.devoirId||p.devoirId; }
  if(p.devoirId){ p.notionId=''; p.subjectId=devoirOf(S,p.devoirId)?.subjectId||p.subjectId; p.method='Travail à rendre'; }
  if(p.notionId) p.subjectId=notionOf(S,p.notionId).subjectId;
  S.timer={subjectId:p.subjectId||'',notionId:p.notionId||'',devoirId:p.devoirId||'',taskId:p.taskId||'',method:p.method,mode:p.mode||'p25',w:p.mode==='perso'?p.w:m.w,b:p.mode==='perso'?p.b:m.b,date:today(),acc:0,since:Date.now()};
  persist(); render();
};
ACT.tPause=()=>{const t=S.timer;t.acc+=Date.now()-t.since;t.since=null;persist();render();};
ACT.tResume=()=>{S.timer.since=Date.now();persist();render();};
ACT.tCancel=()=>confirmBox('Abandonner la session','Le temps de cette session ne sera pas enregistré.','Abandonner',()=>{S.timer=null;persist();render();});
ACT.tStop=()=>{
  const t=S.timer; if(t.since){ t.acc+=Date.now()-t.since; t.since=null; persist(); render(); }
  sessionModal({id:uid(),date:t.date,subjectId:t.subjectId,notionId:t.notionId,devoirId:t.devoirId||'',taskId:t.taskId,method:t.method,minutes:Math.round(timerCalc(t).worked/6e4),source:'chrono'},true,true);
};
function sessionModal(x,isNew,fromTimer){
  const task=S.tasks.find(t=>t.id===x.taskId), work=devoirOf(S,x.devoirId);
  const manual=isNew&&!fromTimer;
  let fields=[
    {n:'date',l:'Date',t:'date',half:true,req:true},{n:'minutes',l:'Temps réellement travaillé (min)',t:'number',half:true,min:1,max:900,req:true},
    ...(isNew&&!fromTimer?[{n:'subjectId',l:'Matière',t:'select',half:true,o:[['','Sans matière'],...S.subjects.map(s=>[s.id,s.name])]},{n:'notionId',l:'Notion',t:'select',half:true,o:[['','Aucune'],...S.notions.map(n=>[n.id,`${subName(n.subjectId)} · ${withKind(kindOf(n),n.title)}`])]},{n:'devoirId',l:'Travail à rendre',t:'select',o:[['','Aucun'],...S.devoirs.map(w=>[w.id,w.title])]},{n:'method',l:'Méthode',t:'select',o:METHODES}]:[]),
    {n:'done',l:'Ce que j’ai accompli',t:'textarea'},
    ...(isNew&&x.notionId!==undefined?[{n:'progress',l:work?`Avancement gagné sur « ${work.title} » (%)`:manual?'Avancement gagné sur la notion ou le travail (%)':'Avancement gagné sur la notion (%)',t:'number',min:0,max:100,help:work?`Actuellement ${devoirPct(work)} %. La quantité accomplie, indépendamment du temps passé.`:'La quantité accomplie, indépendamment du temps passé. Pour une notion, 100 % cumulés la font passer en mémorisation.'}]:[]),
    ...(isNew&&task&&task.status!=='faite'?[{n:'taskStatus',l:`Tâche « ${task.title} »`,t:'select',o:[['à faire','Pas terminée'],['partielle','Partiellement faite'],['faite','Terminée']]}]:[]),
    {n:'concentration',l:'Concentration',t:'scale',max:10},{n:'understanding',l:'Compréhension',t:'scale'},
    {n:'difficulties',l:'Difficultés rencontrées',t:'textarea'},{n:'needReview',l:'Je dois revoir cette notion',t:'check'}
  ];
  if(kindOf(notionOf(S,x.notionId))==='AF') fields=fields.filter(f=>!['understanding','needReview'].includes(f.n));
  if(work) fields=fields.filter(f=>!['understanding','needReview'].includes(f.n));
  formModal(isNew?(fromTimer?'Fin de session':'Session oubliée'):'Modifier la session',fields,x,v=>{
    if(v.date>today()) return 'La date d’une session ne peut pas être dans le futur.';
    closeModal(); if(fromTimer) S.timer=null;
    commit(isNew?'Session enregistrée. Merci pour tes efforts ♡':'Session modifiée',s=>{
      if(!isNew){ const old=s.sessions.find(y=>y.id===x.id); const t=s.tasks.find(t=>t.id===old.taskId); if(t) t.actual=Math.max(0,(t.actual||0)+v.minutes-old.minutes); Object.assign(old,v); return; }
      const rec={...x,...v,progress:+v.progress||0}; delete rec.taskStatus;
      if(rec.notionId) rec.subjectId=notionOf(s,rec.notionId)?.subjectId||rec.subjectId;
      s.sessions.push(rec);
      const dw=devoirOf(s,rec.devoirId);
      if(dw){ rec.notionId=''; rec.subjectId=dw.subjectId||rec.subjectId; }
      const t=s.tasks.find(t=>t.id===rec.taskId), n=notionOf(s,rec.notionId);
      if(t){ t.actual=(t.actual||0)+rec.minutes; if(v.taskStatus&&v.taskStatus!=='à faire'){ t.status=v.taskStatus; if(v.taskStatus==='partielle') t.pct=rec.progress||50; } }
      if(dw){
        if(rec.progress>0){ const added=addWork(dw,rec.progress); if(t&&t.devoirId===dw.id&&t.status==='faite') t.devAdded=added; }
        else if(t&&t.devoirId===dw.id&&t.status==='faite') applyTask(s,t);
        if(dw.status==='À faire') dw.status='En cours';
      }
      if(n){
        if(v.difficulties) n.difficulties=v.difficulties;
        const wasLearning=LEARN.includes(n.status), before=JSON.stringify(n), finished=t&&t.status==='faite';
        if(wasLearning){ if(finished&&!rec.progress&&!t.applied) applyTask(s,t); else addProgress(n,rec.progress,rec.date); }
        if(finished&&!t.applied) t.applied=before;
        if(!wasLearning) applyReview(s,n,{date:rec.date,understanding:rec.understanding,needReview:rec.needReview});
        else { if(rec.understanding) n.understanding=rec.understanding; if(rec.needReview) n.nextReview=addDays(rec.date,1); n.lastReview=rec.date; if(n.status==='Non commencé'||n.status==='À découvrir') n.status='En cours d’apprentissage'; }
      }
    });
    return false;
  },{extra:isNew?'':btn('Supprimer','delSession','danger',`data-id="${x.id}"`),cancel:fromTimer?'Retour au chrono':'Annuler'});
}
ACT.manualSession=()=>sessionModal({id:uid(),date:today(),subjectId:'',notionId:'',method:'Active recall',source:'manuel'},true,false);
ACT.editSession=el=>sessionModal(S.sessions.find(x=>x.id===el.dataset.id),false,false);
ACT.delSession=el=>{closeModal();commit('Session supprimée',s=>{const x=s.sessions.find(y=>y.id===el.dataset.id),t=s.tasks.find(t=>t.id===x.taskId); if(t) t.actual=Math.max(0,t.actual-x.minutes); s.sessions=s.sessions.filter(y=>y!==x);});};
function tick(){
  if(!S.timer) { document.title=S.settings.appName; return; }
  const c=timerCalc(S.timer), el=$('#tclock'), shown=c.left==null?c.worked:Math.ceil(c.left/1000)*1000;
  if(el){ el.textContent=clock(shown); $('#tphase').textContent=!S.timer.since?'En pause':c.phase==='pause'?'Pause bien méritée ☕':c.cycle?`Concentration · cycle ${c.cycle}`:'Concentration'; $('#tworked').textContent=`Temps de travail cumulé : ${clock(c.worked)}`; }
  const chip=$('#tchip'); if(chip) chip.textContent=`⏱ ${clock(shown)}`;
  if(tick.phase&&tick.phase!==c.phase&&S.timer.since) toast(c.phase==='pause'?'C’est l’heure de la pause ☕':'On reprend en douceur ✿');
  tick.phase=c.phase;
}

/* ----- humeur ----- */
const MOOD_SCALES=[['humeur','Humeur générale','🌧️','🌸'],['stress','Stress','calme','très fort'],['fatigue','Fatigue','reposée','épuisée'],['energie','Énergie','vide','pleine'],['motivation','Motivation','faible','forte'],['concentration','Concentration','dispersée','focus'],['confiance','Confiance en moi','fragile','solide'],['sommeil','Qualité du sommeil','mauvaise','excellente'],['satisfaction','Satisfaction de ma journée','peu','beaucoup']];
const moodColor=v=>v==null?'transparent':v<=2?'#C9B8E0':v<=4?'#E5D9F2':v<=6?'#F3E4DF':v<=8?'#F8C8DC':'#E8A5B5';
const moodFields=()=>[{n:'emotions',l:'Mes émotions',t:'multi',o:EMOTIONS.map(([n,e])=>[n,`${e} ${n}`])},...MOOD_SCALES.map(([n,l,a,b])=>({n,l,t:'scale',max:10,help:`1 ${a} · 10 ${b}`})),{n:'sleepHours',l:'Heures dormies',t:'number',min:0,max:24,step:'0.25'},{n:'note',l:'Un mot sur ma journée (facultatif)',t:'textarea'}];
function viewHumeur(){
  const d=UI.moodDate||today(), m=S.moods[d]||{}, month=UI.moodMonth||today().slice(0,7), first=month+'-01', start=weekStart(first);
  const days=Array.from({length:30},(_,i)=>addDays(today(),i-29)), series=(k,n,c)=>({name:n,color:c,values:days.map(x=>S.moods[x]?.[k]??null)});
  const cal=`<div class="month moodcal">${['l','m','m','j','v','s','d'].map(x=>`<b>${x}</b>`).join('')}${Array.from({length:42},(_,i)=>{const x=addDays(start,i),mm=S.moods[x];return `<button type="button" data-act="moodDay" data-d="${x}" class="${x.slice(0,7)!==month?'out':''} ${x===d?'today':''}" style="background:${moodColor(mm?.humeur)}" aria-label="${fmtDate(x)}${mm?.humeur?`, humeur ${mm.humeur} sur 10`:''}"><span>${+x.slice(8)}</span><small>${(EMOTIONS.find(e=>e[0]===mm?.emotions?.[0])||[])[1]||''}</small></button>`}).join('')}</div>`;
  return pageHead('Mood tracker','Tout est facultatif et reste privé.')+
  card(d===today()?'Aujourd’hui':fmtDate(d),`<input type="date" id="moodDate" value="${d}" max="${today()}" data-change="moodDate" aria-label="Date"><form id="moodForm" data-d="${d}">${fieldsHTML(moodFields(),m)}<p class="muted">Retoucher une valeur choisie la désélectionne.</p><div class="row"><button class="btn primary" type="submit">Enregistrer mon ressenti</button>${S.moods[d]?btn('Effacer ce jour','moodDel','ghost',`data-d="${d}"`):''}</div></form>`,{cls:'blush'})+
  card(fmtDate(first,{month:'long',year:'numeric'}),`<div class="row">${btn('‹','moodMonth','sm ghost','data-n="-1" aria-label="Mois précédent"')}${btn('›','moodMonth','sm ghost','data-n="1" aria-label="Mois suivant"')}</div>${cal}${legend([['1–2','#C9B8E0'],['3–4','#E5D9F2'],['5–6','#F3E4DF'],['7–8','#F8C8DC'],['9–10','#E8A5B5']])}`)+
  card('Évolution sur 30 jours',lineChart(days.map(fmtShort),[series('humeur','Humeur','#D97A9B'),series('energie','Énergie','#9DBB91'),series('stress','Stress','#B79AD6'),series('fatigue','Fatigue','#D9A98F')]));
}
ACT.moodDay=el=>{ if(el.dataset.d>today()) return toast('Ce jour n’est pas encore arrivé.'); UI.moodDate=el.dataset.d; render(); scrollTo(0,0); };
ACT.moodMonth=el=>{const x=toUTC((UI.moodMonth||today().slice(0,7))+'-01');x.setUTCMonth(x.getUTCMonth()+ +el.dataset.n);UI.moodMonth=iso(x).slice(0,7);render();};
ACT.moodDel=el=>commit('Ressenti effacé',s=>delete s.moods[el.dataset.d]);
function saveMood(form){
  const d=form.dataset.d, v=readForm(form,moodFields());
  if(v.sleepHours!==''&&(v.sleepHours<0||v.sleepHours>24)) return toast('Les heures dormies doivent être entre 0 et 24.');
  commit('Ressenti enregistré ♡',s=>s.moods[d]=v);
  const tired=(v.fatigue>=8)||(v.energie!=null&&v.energie<=3)||(v.stress>=8);
  if(d===today()&&tired&&!S.adjust[d]) proposeLight(d,'Tu indiques une journée éprouvante. Veux-tu une version plus légère ? Rien ne change sans ton accord.');
}
function proposeLight(d,reason,factor=.5){
  openModal('Alléger cette journée ?',`<p>${esc(reason)}</p><ul><li>Capacité de révision réduite à ${Math.round(factor*100)} %</li><li>Les tâches les plus exigeantes sont redistribuées</li><li>Tes événements et tâches personnelles ne bougent pas</li></ul>`,{submit:'Oui, voir l’aperçu',cancel:'Non, je garde mon plan',onSubmit:()=>{
    const apply=s=>{ s.adjust[d]={factor,reason:'fatigue'}; };
    if(S.planInfo){ closeModal(); commit('Journée allégée',apply); previewPlan({from:d<today()?today():d},'Redistribution avec la journée allégée.'); }
    else { closeModal(); commit('Journée allégée',apply); }
    return false; }});
}

/* ----- journal ----- */
function journalList(){
  const q=norm(UI.journalQ), l=[...S.journal].filter(j=>!q||norm(j.text+' '+(j.title||'')).includes(q)).sort((a,b)=>(b.date+b.id).localeCompare(a.date+a.id));
  return l.length?l.map(j=>`<article class="card entry"><p class="date">${fmtDate(j.date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p>${j.title?`<h3>${esc(j.title)}</h3>`:''}<p class="pre">${esc(j.text)}</p><div class="row">${btn('Modifier','editEntry','sm ghost',`data-id="${j.id}"`)}</div></article>`).join(''):empty(S.journal.length?'Aucune page ne correspond.':'Cet espace est à toi. Écris ce que tu veux, quand tu veux.');
}
function viewJournal(){ return pageHead('Journal personnel','Écris librement. Ces pages ne sont analysées par rien.',btn('+ Nouvelle page','addEntry','primary')+btn('Bilan du jour','go','ghost','data-v="bilan"'))+`<div class="filters"><input type="search" id="jq" placeholder="Rechercher dans mon journal…" value="${esc(UI.journalQ)}" data-input="jq" aria-label="Rechercher"></div><div class="stack" id="jlist">${journalList()}</div>`; }
function entryModal(j,isNew){ formModal(isNew?'Nouvelle page':'Modifier la page',[{n:'date',l:'Date',t:'date',req:true},{n:'title',l:'Titre (facultatif)'},{n:'text',l:'Ce que je ressens',t:'textarea',rows:10,req:true}],j,v=>{closeModal();commit('Page enregistrée',s=>{if(isNew)s.journal.push({id:j.id,...v});else Object.assign(s.journal.find(x=>x.id===j.id),v);});return false;},{extra:isNew?'':btn('Supprimer','delEntry','danger',`data-id="${j.id}"`)}); }
ACT.addEntry=()=>entryModal({id:uid(),date:today()},true);
ACT.editEntry=el=>entryModal(S.journal.find(x=>x.id===el.dataset.id),false);
ACT.delEntry=el=>{closeModal();commit('Page supprimée',s=>s.journal=s.journal.filter(x=>x.id!==el.dataset.id));};

/* ----- bilan quotidien ----- */
const BILAN_Q=[['accompli','Qu’ai-je accompli aujourd’hui ?'],['comprises','Quelles notions ai-je comprises ?'],['arevoir','Quelles notions dois-je revoir ?'],['objectifs','Ai-je atteint mes objectifs ?'],['ressenti','Comment me suis-je sentie ?'],['fiere','De quoi suis-je fière aujourd’hui ?'],['obstacle','Qu’est-ce qui m’a empêchée d’avancer ?'],['demain','Que pourrais-je améliorer demain ?']];
function bilanPrefill(d){
  const tk=tasksOn(d), ss=S.sessions.filter(x=>x.date===d), es=S.essentials[d]||[];
  const names=f=>[...new Set(ss.filter(f).map(x=>notionOf(S,x.notionId)?.title).filter(Boolean))].join(', ');
  return {accompli:[...tk.filter(t=>t.status==='faite').map(t=>'• '+t.title),...ss.map(x=>x.done?'• '+x.done:'').filter(Boolean)].join('\n'),comprises:names(x=>x.understanding>=4),arevoir:names(x=>x.needReview||(x.understanding&&x.understanding<=2)),objectifs:es.length?`${es.filter(e=>e.done).length} objectif(s) essentiel(s) sur ${es.length}`:'',ressenti:(S.moods[d]?.emotions||[]).join(', ')};
}
function bilanSummary(d,b){
  const tk=tasksOn(d), done=tk.filter(t=>t.status==='faite').length, part=tk.filter(t=>t.status==='partielle').length, mins=minutesOn(d);
  const out=[mins?`Tu as consacré ${dur(mins)} à tes révisions.`:'Aucun temps de révision enregistré : un jour de pause ou de vie bien remplie a aussi sa place.'];
  if(tk.length) out.push(`${done} tâche(s) terminée(s)${part?` et ${part} avancée(s)`:''} sur ${tk.length}.`);
  if(b.fiere) out.push(`Ta fierté du jour : ${b.fiere}`);
  out.push(b.obstacle?'Tu as identifié ce qui t’a freinée, c’est une information utile pour ajuster la suite.':'Prendre le temps de faire ce bilan est déjà un effort à saluer.');
  return out.join(' ');
}
function viewBilan(){
  const d=UI.bilanDate||today(), saved=S.bilans[d], v=saved||bilanPrefill(d), left=tasksOn(d).filter(t=>t.status==='à faire').length;
  const fields=BILAN_Q.map(([n,l])=>({n,l,t:'textarea',rows:2}));
  return pageHead('Bilan du jour',`${fmtDate(d)} · tes efforts comptent autant que tes résultats.`)+
  card('',`<input type="date" id="bilanDate" value="${d}" max="${today()}" data-change="bilanDate" aria-label="Date"><p>Temps réellement travaillé (d’après tes sessions) : <b>${dur(minutesOn(d))}</b> ${btn('+ Session oubliée','manualSession','sm ghost')}</p><form id="bilanForm" data-d="${d}">${fieldsHTML(fields,v)}<button class="btn primary" type="submit">Enregistrer et voir mon résumé</button></form>`)+
  (saved?card('Résumé de ma journée',`<p>${esc(saved.summary)}</p>${left?`<p>${left} tâche(s) peuvent être redistribuées.</p>`:''}<div class="row">${S.planInfo?btn('Adapter le planning à partir de demain','adaptTomorrow','primary',`data-d="${d}"`):''}${btn('Prévoir un lendemain plus léger','lightTomorrow','ghost',`data-d="${d}"`)}</div>`,{cls:'sage'}):'');
}
function saveBilan(form){
  const d=form.dataset.d, v=readForm(form,BILAN_Q.map(([n,l])=>({n,l,t:'textarea'})));
  v.summary=bilanSummary(d,v);
  commit('Bilan enregistré ♡',s=>s.bilans[d]=v);
}
ACT.adaptTomorrow=el=>{
  const d=el.dataset.d, tom=addDays(d>today()?d:today(),1);
  commit('Tâches non terminées libérées pour être redistribuées',s=>{ for(const t of s.tasks) if(t.date===d&&t.status==='à faire'&&t.auto&&!t.locked) t.status='reportée'; },{quiet:true});
  previewPlan({from:tom},'Voici la proposition à partir de demain. Rien ne change sans validation.');
};
ACT.lightTomorrow=el=>proposeLight(addDays(today(),1),'Prévoir un lendemain plus doux.',.65);

/* ===== STATISTIQUES, RÉCOMPENSES, ASSISTANT ===== */
function statsRange(){
  const f=UI.stats, t=today(); let from,to=t;
  if(f.period==='week') from=weekStart(t);
  else if(f.period==='month') from=t.slice(0,8)+'01';
  else if(f.period==='custom'){ from=f.from||addDays(t,-29); to=f.to||t; }
  else if(f.period==='all'){ from=[...S.sessions.map(x=>x.date),...S.tasks.map(x=>x.date),...Object.keys(S.moods),t].sort()[0]; if(from>t) from=t; }
  else from=addDays(t,-(+f.period-1));
  if(from>to) [from,to]=[to,from];
  return {from,to};
}
const statSessions=()=>{const {from,to}=statsRange();return S.sessions.filter(x=>x.date>=from&&x.date<=to&&(!UI.stats.subject||x.subjectId===UI.stats.subject));};
function viewStats(){
  const f=UI.stats, {from,to}=statsRange(), ss=statSessions(), sid=f.subject, t=today();
  const inR=d=>d>=from&&d<=to;
  const tk=S.tasks.filter(x=>inR(x.date)&&x.date<=t&&wasPlanned(x)&&(!sid||x.subjectId===sid));
  const ns=S.notions.filter(n=>!sid||n.subjectId===sid);
  const studied=ns.filter(n=>n.reviewCount>0||n.progress>0||S.sessions.some(x=>x.notionId===n.id)).length;
  const mastered=ns.filter(n=>n.status==='Maîtrisé').length;
  const n=diffDays(from,to)+1, days=Array.from({length:Math.min(n,400)},(_,i)=>addDays(from,i));
  const h=m=>+(m/60).toFixed(2);
  const dayList=days.slice(-31);
  const weeks=[...new Set(days.map(weekStart))].slice(-16);
  const planned=d=>sum(S.tasks.filter(x=>x.date===d&&wasPlanned(x)&&(!sid||x.subjectId===sid)),x=>x.minutes);
  const real=d=>sum(ss.filter(x=>x.date===d),x=>x.minutes);
  const wk=(fn,w)=>sum(Array.from({length:7},(_,i)=>addDays(w,i)).filter(inR),fn);
  const bySub=[...S.subjects.map(s=>({label:s.name,color:s.color,value:sum(ss.filter(x=>x.subjectId===s.id),x=>x.minutes)})),{label:'Autre',color:'#C9AEB6',value:sum(ss.filter(x=>!subjectOf(S,x.subjectId)),x=>x.minutes)}];
  const byMet=METHODES.map((m,i)=>({label:m,color:PAL[i%PAL.length],value:sum(ss.filter(x=>x.method===m),x=>x.minutes)}));
  const md=dayList, mser=(k,l,c)=>lineChart(md.map(fmtShort),[{name:l,color:c,values:md.map(d=>S.moods[d]?.[k]??null)}]);
  const sessConc=md.map(d=>{const a=ss.filter(x=>x.date===d&&x.concentration);return a.length?+(sum(a,x=>x.concentration)/a.length).toFixed(1):null;});
  const hs=Array.from({length:7*18},(_,i)=>addDays(weekStart(to),-7*17+i));
  const lvl=m=>!m?0:m<45?1:m<120?2:m<240?3:4;
  const heat=`<div class="scroll"><div class="heat">${hs.map(d=>{const m=sum(S.sessions.filter(x=>x.date===d&&(!sid||x.subjectId===sid)),x=>x.minutes);return `<i class="l${lvl(m)}${d>to?' future':''}" data-tip="${fmtShort(d)} : ${dur(m)}" title="${fmtShort(d)} : ${dur(m)}"></i>`}).join('')}</div></div><p class="muted">18 semaines · du plus clair au plus foncé : 0, moins de 45 min, moins de 2 h, moins de 4 h, 4 h et plus.</p>`;
  const pairs=[['sleepHours','Heures de sommeil','h'],['sommeil','Qualité du sommeil'],['humeur','Humeur'],['concentration','Concentration']];
  const assoc=pairs.map(([k,l])=>{
    const pts=days.filter(d=>S.moods[d]&&S.moods[d][k]!=null&&S.moods[d][k]!=='').map(d=>[+S.moods[d][k],sum(S.sessions.filter(x=>x.date===d),x=>x.minutes)/60,d]);
    if(pts.length<7) return `<div><h3>${l} et temps travaillé</h3><p class="muted">${pts.length}/7 jours renseignés. Le graphique apparaît à partir de 7.</p></div>`;
    const r=pearson(pts);
    const txt=r==null?'Pas de variation exploitable.':Math.abs(r)<.3?'Pas de tendance nette.':r>0?'Sur ces jours, les deux valeurs tendent à monter ensemble.':'Sur ces jours, quand l’une monte, l’autre tend à baisser.';
    return `<div><h3>${l} et temps travaillé</h3>${scatter(pts,l,'heures')}<p class="muted">${txt}${r!=null?` (r = ${r.toFixed(2).replace('.',',')}, ${pts.length} jours)`:''}</p></div>`;
  }).join('');
  const done=tk.filter(x=>x.status==='faite').length;
  return pageHead('Statistiques',`Du ${fmtShort(from)} au ${fmtShort(to)}`,btn('Exporter en CSV','exportCSV','ghost'))+
  `<div class="filters"><select id="sper" data-change="sper" aria-label="Période">${opt([['7','7 derniers jours'],['30','30 derniers jours'],['week','Cette semaine'],['month','Ce mois-ci'],['all','Depuis le début'],['custom','Dates au choix']],f.period)}</select><select id="ssub" data-change="ssub" aria-label="Matière">${opt([['','Toutes les matières'],...S.subjects.map(x=>[x.id,x.name])],sid)}</select>${f.period==='custom'?`<input type="date" id="sfrom" value="${from}" data-change="sfrom" aria-label="Du"><input type="date" id="sto" value="${to}" data-change="sto" aria-label="Au">`:''}</div>
  ${card('',`<div class="kpis"><div><b>${dur(sum(ss,x=>x.minutes))}</b><span>sur la période</span></div><div><b>${dur(sum(S.sessions.filter(x=>!sid||x.subjectId===sid),x=>x.minutes))}</b><span>au total</span></div><div><b>${tk.length?Math.round(done/tk.length*100)+' %':'—'}</b><span>tâches terminées (${done}/${tk.length})</span></div><div><b>${studied}</b><span>notions étudiées</span></div><div><b>${mastered}</b><span>maîtrisées</span></div><div><b>${ns.length-mastered}</b><span>restant à travailler</span></div><div><b>${S.devoirs.filter(w=>w.status==='Rendu'&&inR(w.sentAt||w.due)&&(!sid||w.subjectId===sid)).length}</b><span>travaux rendus</span></div></div><p class="muted">Les notions reflètent leur état actuel. Les tâches futures ne sont pas comptées.</p>`)}
  <div class="grid-cards charts">
  ${card('Heures par jour : prévu et réel',barChart(dayList.map(d=>+d.slice(8)+'/'+d.slice(5,7)),[{name:'Prévu',color:'#E5D9F2',values:dayList.map(d=>h(planned(d)))},{name:'Réel',color:'#D97A9B',values:dayList.map(d=>h(real(d)))}],{fmt:v=>dur(v*60),unit:' h'})+(n>31?'<p class="muted">31 derniers jours de la période.</p>':''))}
  ${card('Heures par semaine',barChart(weeks.map(fmtShort),[{name:'Prévu',color:'#E5D9F2',values:weeks.map(w=>h(wk(planned,w)))},{name:'Réel',color:'#B79AD6',values:weeks.map(w=>h(wk(real,w)))}],{fmt:v=>dur(v*60),unit:' h'}))}
  ${card('Temps par matière',donut(bySub,{fmt:dur}))}
  ${card('Méthodes de révision',donut(byMet,{fmt:dur}))}
  ${card('Progression par matière',S.subjects.length?`<ul class="progress-list">${S.subjects.filter(x=>!sid||x.id===sid).map(x=>{const p=progressOf(x.id);return `<li><span>${esc(x.name)}</span><small>${p==null?'—':Math.round(p)+' %'}</small>${bar(p||0,x.color)}</li>`}).join('')}</ul>`:noData)}
  ${card('Concentration',lineChart(md.map(fmtShort),[{name:'Mood tracker',color:'#9DBB91',values:md.map(d=>S.moods[d]?.concentration??null)},{name:'Sessions',color:'#D97A9B',values:sessConc}]))}
  ${card('Motivation',mser('motivation','Motivation','#D97A9B'))}
  ${card('Stress',mser('stress','Stress','#B79AD6'))}
  ${card('Sommeil (heures)',lineChart(md.map(fmtShort),[{name:'Heures dormies',color:'#8FB4C9',values:md.map(d=>S.moods[d]?.sleepHours===''?null:S.moods[d]?.sleepHours??null)}],{min:0,max:Math.max(12,...md.map(d=>+S.moods[d]?.sleepHours||0))}))}
  </div>
  ${card('Heatmap de révision',heat)}
  ${card('Associations observées',`<p class="note">Ce sont des associations dans tes propres données, pas des relations de cause à effet. D’autres facteurs peuvent les expliquer et un petit nombre de jours les rend fragiles. Toutes matières confondues.</p><div class="grid-cards">${assoc}</div>`)}
  <p class="muted">Touche un point ou une barre pour voir sa valeur.</p>`;
}

/* ----- récompenses ----- */
function badges(){
  const total=sum(S.sessions,x=>x.minutes), days=[...new Set(S.sessions.map(x=>x.date))].sort();
  const regular=days.some(d=>days.filter(x=>x>=d&&x<=addDays(d,6)).length>=5);
  const rest=(()=>{ if(!days.length) return false; for(let d=addDays(days[0],1);d<today();d=addDays(d,1)) if((S.settings.restDays||[]).includes(dow(d))&&!days.includes(d)) return true; return false; })();
  const chapDone=S.chapters.some(c=>{const n=S.notions.filter(n=>n.chapterId===c.id);return n.length&&n.every(n=>n.status==='Maîtrisé');});
  const subDone=S.subjects.some(x=>{const n=S.notions.filter(n=>n.subjectId===x.id);return n.length&&n.every(n=>!LEARN.includes(n.status));});
  return [['🌱','Première session',days.length>0,'Enregistrer une session'],['⏳','10 heures de travail',total>=600,dur(total)+' sur 10 h'],['🌷','25 heures',total>=1500,dur(total)+' sur 25 h'],['👑','50 heures',total>=3000,dur(total)+' sur 50 h'],['📖','Premier chapitre maîtrisé',chapDone,'Toutes les notions d’un chapitre maîtrisées'],['🎀','Une semaine régulière',regular,'5 jours de révision sur 7, repos compris'],['🛁','Repos respecté',rest,'Un jour de repos choisi, vraiment reposé'],['🏆','Matière entièrement révisée',subDone,'Toutes les notions d’une UE découvertes'],['💗','Prendre soin de soi',Object.keys(S.moods).length>=7,'7 ressentis notés'],['📎','Premier travail rendu',S.devoirs.some(w=>w.status==='Rendu'),'Marquer un travail comme rendu'],['⭐','Premier bilan',Object.keys(S.bilans).length>0,'Faire un bilan du jour']];
}
function viewRecompenses(){
  const b=badges(), stars=S.tasks.filter(t=>t.status==='faite').length, hearts=Object.values(S.essentials).flat().filter(e=>e.done).length;
  if(!S.settings.rewards) return pageHead('Récompenses','Les récompenses sont désactivées.')+card('',btn('Les réactiver dans les Paramètres','go','','data-v="parametres"'));
  return pageHead('Mes petites victoires',`${b.filter(x=>x[2]).length} badge(s) sur ${b.length}. Rien n’est jamais retiré à cause d’une pause.`)+
  card('',`<div class="kpis"><div><b>⭐ ${stars}</b><span>étoiles (tâches terminées)</span></div><div><b>💗 ${hearts}</b><span>cœurs (objectifs essentiels)</span></div><div><b>${new Set(S.sessions.map(x=>x.date)).size}</b><span>jours de révision</span></div></div>`,{cls:'blush'})+
  `<div class="badges">${b.map(([e,l,ok,h])=>`<div class="badge ${ok?'on':''}"><span>${e}</span><b>${l}</b><small>${ok?'Obtenu ✓':h}</small></div>`).join('')}</div>`;
}
function checkCelebrations(){
  if(!S.settings.rewards) return;
  for(const x of S.subjects){
    const n=S.notions.filter(n=>n.subjectId===x.id), key='sub-'+x.id;
    if(n.length&&n.every(n=>!LEARN.includes(n.status))&&!S.celebrated.includes(key)){
      S.celebrated.push(key); persist();
      const box=document.createElement('div'); box.className='confetti'; box.setAttribute('aria-hidden','true');
      box.innerHTML=Array.from({length:22},(_,i)=>`<i style="left:${(i*4.6)%100}%;animation-delay:${(i%7)*.12}s">${['♡','✿','★','🎀'][i%4]}</i>`).join('');
      document.body.append(box); setTimeout(()=>box.remove(),3500);
      setTimeout(()=>toast(`🎉 Toutes les notions de ${x.name} ont été découvertes !`),50);
    }
  }
}

/* ----- assistant ----- */
function proposalHTML(p,i){
  const subs=[['','Choisir la matière…'],...S.subjects.map(x=>[x.id,x.name])];
  const on=`<label class="check"><input type="checkbox" id="p${i}_on" checked> <span>Appliquer</span></label>`;
  const src=`<p class="muted">« ${esc(p.source)} »</p>`;
  let b='';
  if(p.kind==='event') b=`<h3>Ajouter un événement</h3>${p.note?`<p class="note">${p.note}</p>`:''}<div class="fgrid">${[{n:`p${i}_type`,l:'Type',t:'select',o:TYPES_EV},{n:`p${i}_date`,l:'Date',t:'date'},{n:`p${i}_start`,l:'Début',t:'time'},{n:`p${i}_end`,l:'Fin',t:'time'}].map(f=>`<div>${field(f,{[f.n]:p[f.n.split('_')[1]]})}</div>`).join('')}</div>${p.allDay?'<p class="muted">Toute la journée si les horaires restent vides.</p>':''}${p.date?`<p><b>${fmtDate(p.date)}</b></p>`:''}`;
  if(p.kind==='exam') b=`<h3>Modifier une date d’examen</h3><p>Nouvelle date proposée :</p><div class="fgrid"><div>${field({n:`p${i}_subjectId`,l:'Matière',t:'select',o:subs},{[`p${i}_subjectId`]:p.subjectId})}</div><div>${field({n:`p${i}_date`,l:'Date',t:'date'},{[`p${i}_date`]:p.date})}</div></div>`;
  if(p.kind==='devoir') b=`<h3>Ajouter un travail à rendre</h3><div class="fgrid">${[{n:`p${i}_title`,l:'Intitulé'},{n:`p${i}_type`,l:'Type',t:'select',o:TYPES_DEVOIR},{n:`p${i}_subjectId`,l:'Matière',t:'select',o:[['','Sans matière'],...S.subjects.map(x=>[x.id,x.name])]},{n:`p${i}_date`,l:'Date limite',t:'date'},{n:`p${i}_time`,l:'Heure limite (facultatif)',t:'time'},{n:`p${i}_minutes`,l:'Temps estimé (min), à confirmer',t:'number',min:10,max:6000}].map(f=>`<div>${field(f,{[f.n]:f.n.endsWith('_minutes')?120:p[f.n.split('_')[1]]})}</div>`).join('')}</div>`;
  if(p.kind==='light') b=`<h3>Alléger une journée</h3><p>${fmtDate(p.date)} : capacité de révision réduite de moitié. Prends soin de toi.</p>`;
  if(p.kind==='weak') b=`<h3>Marquer comme « À revoir »</h3><div class="fgrid"><div>${field({n:`p${i}_target`,l:'Élément concerné',t:'select',o:[...p.candidates.map(c=>[`${c.type}:${c.id}`,`${c.type==='chapter'?'Chapitre':'Notion'} : ${c.title}`]),['new','Créer une nouvelle notion']]},{[`p${i}_target`]:p.target})}</div><div>${field({n:`p${i}_subjectId`,l:'Matière (si nouvelle notion)',t:'select',o:subs},{[`p${i}_subjectId`]:p.subjectId})}</div></div>${field({n:`p${i}_topic`,l:'Intitulé (si nouvelle notion)'},{[`p${i}_topic`]:p.topic})}`;
  if(p.kind==='items') b=`<h3>Ajouter ${p.count} ${p.what==='chapter'?'chapitre(s)':p.what==='notion'?'notion(s)':p.what}</h3><div class="fgrid"><div>${field({n:`p${i}_subjectId`,l:'Matière',t:'select',o:subs},{[`p${i}_subjectId`]:p.subjectId})}</div><div>${field({n:`p${i}_minutes`,l:'Temps par élément (min), à confirmer',t:'number',min:5,max:3000},{[`p${i}_minutes`]:p.what==='chapter'?120:MINUTES_DEFAUT[p.what]||45})}</div></div>${field({n:`p${i}_titles`,l:'Titres, un par ligne (à remplacer par les vrais)',t:'textarea',rows:Math.min(p.count,6)},{[`p${i}_titles`]:Array.from({length:p.count},(_,k)=>MINUTES_DEFAUT[p.what]?`${p.what} à nommer ${k+1}`:`${p.what==='chapter'?'Chapitre':'Notion'} à nommer ${k+1}`).join('\n')})}`;
  if(p.kind==='unknown') return card('',`${src}<p class="note">${p.why}</p><div class="row">${btn('Formulaire événement','addEvent','sm ghost')}${btn('Formulaire notion','addNotion','sm ghost')}</div>`);
  return card('',src+b+on);
}
function viewAssistant(){
  const ex=['Je travaille samedi de 9 h à 17 h.','J’ai un rendez-vous mardi à 14 h.','Je n’ai pas compris le chapitre sur la régulation des génomes.','J’ai trois nouveaux chapitres en bioinformatique.','Je suis trop fatiguée aujourd’hui.','Mon examen a été déplacé au 12 janvier.','J’ai un compte rendu de TP à rendre le 15 décembre.'];
  const p=UI.proposals;
  return pageHead('Assistant de planification','Écris avec tes mots, vérifie, puis valide.')+
  card('',`<p class="note"><b>Ce n’est pas une intelligence artificielle.</b> L’assistant reconnaît des formulations simples à l’aide de règles, directement sur ton appareil. Une vraie IA demanderait une API externe, généralement payante, et l’envoi de tes phrases à un serveur. Pour le reste, utilise les formulaires.</p><label for="atext">Ce qui change</label><textarea id="atext" rows="4" data-input="atext" placeholder="Une phrase par information">${esc(UI.assistantText)}</textarea><div class="row">${btn('Voir les changements proposés','analyze','primary')}</div><details><summary>Exemples compris</summary><div class="chips">${ex.map(e=>btn(esc(e),'example','sm ghost',`data-v="${esc(e)}"`)).join('')}</div></details>`,{cls:'lilac'})+
  (p?`<div class="stack">${p.map(proposalHTML).join('')}</div>${p.some(x=>x.kind!=='unknown')?`<div class="row">${btn('Valider les changements cochés','applyProposals','primary')}${btn('Tout annuler','clearProposals','ghost')}</div>`:''}`:'');
}
ACT.example=el=>{UI.assistantText=(UI.assistantText?UI.assistantText+'\n':'')+el.dataset.v;render();};
ACT.analyze=()=>{ if(!UI.assistantText.trim()) return toast('Écris au moins une phrase.'); UI.proposals=parseMessage(S,UI.assistantText); render(); };
ACT.clearProposals=()=>{UI.proposals=null;render();};
ACT.applyProposals=()=>{
  const chosen=[];
  for(const [i,p] of UI.proposals.entries()){
    if(p.kind==='unknown'||!$(`#p${i}_on`)?.checked) continue;
    const val=k=>$(`#f_p${i}_${k}`)?.value.trim();
    const x={...p}; for(const k of ['type','title','time','date','start','end','subjectId','target','topic','minutes','titles']) if(val(k)!==undefined) x[k]=val(k);
    if(x.kind==='event'){ if(!x.date) return toast('Une date manque.'); x.allDay=!x.start&&!x.end; if(!x.allDay&&(!x.start||!x.end||x.start===x.end)) return toast('Vérifie les horaires de l’événement.'); }
    if((x.kind==='exam'||x.kind==='items'||(x.kind==='weak'&&x.target==='new'))&&!x.subjectId) return toast('Choisis la matière concernée (ajoute-la d’abord si besoin).');
    if(x.kind==='devoir'&&(!x.title||!x.date||!(+x.minutes>=10))) return toast('Pour un travail à rendre, il faut un intitulé, une date limite et un temps estimé.');
    if(x.kind==='exam'&&!x.date) return toast('La date d’examen manque.');
    chosen.push(x);
  }
  if(!chosen.length) return toast('Aucun changement coché.');
  commit(`${chosen.length} changement(s) appliqué(s)`,s=>{
    const mk=(title,subjectId,extra)=>s.notions.push({id:uid(),title,subjectId,chapterId:'',status:'Non commencé',minutes:45,difficulty:3,importance:3,understanding:0,memory:0,reviewCount:0,step:0,progress:0,...extra});
    for(const p of chosen){
      if(p.kind==='event') s.events.push({id:uid(),type:p.type,title:'',date:p.date,start:p.start,end:p.end,allDay:p.allDay,recur:'none',flex:'Fixe',except:[]});
      if(p.kind==='exam') subjectOf(s,p.subjectId).examDate=p.date;
      if(p.kind==='devoir') s.devoirs.push({id:uid(),title:p.title,type:p.type,subjectId:p.subjectId||'',due:p.date,dueTime:p.time||'',minutes:+p.minutes,status:'À faire',progress:0,importance:3,steps:[]});
      if(p.kind==='light') s.adjust[p.date]={factor:p.factor,reason:'fatigue'};
      if(p.kind==='items') for(const title of p.titles.split('\n').map(t=>t.trim()).filter(Boolean)){ if(p.what==='chapter') s.chapters.push({id:uid(),subjectId:p.subjectId,parentId:null,title,minutes:+p.minutes||0}); else mk(title,p.subjectId,{minutes:+p.minutes||45,...(MINUTES_DEFAUT[p.what]?{kind_cat:p.what}:{})}); }
      if(p.kind==='weak'){
        const weak=n=>Object.assign(n,{status:'À revoir',understanding:1,progress:0,step:0,nextReview:addDays(today(),1)});
        if(p.target==='new') mk(p.topic||'Notion à revoir',p.subjectId,{status:'À revoir',understanding:1,nextReview:addDays(today(),1)});
        else { const [type,id]=p.target.split(':'); if(type==='notion') weak(notionOf(s,id)); else { const ch=s.chapters.find(c=>c.id===id), ns=s.notions.filter(n=>n.chapterId===id); if(ns.length) ns.forEach(weak); else mk(ch.title,ch.subjectId,{chapterId:id,status:'À revoir',understanding:1,minutes:+ch.minutes||60,nextReview:addDays(today(),1)}); } }
      }
    }
  });
  UI.proposals=null; UI.assistantText=''; render();
  proposeReplan('Tes informations ont été enregistrées.');
};

/* ===== TRAVAUX À RENDRE ===== */
/* Ajoute de l'avancement ; renvoie la part réellement ajoutée (pour pouvoir annuler) */
function addWork(w,pct){
  const before=+w.progress||0, base=Math.max(before,devoirPct({...w,status:'En cours'}));
  w.progress=Math.round(clamp(base+(+pct||0),0,100)*10)/10;
  if(w.status==='À faire') w.status='En cours';
  return Math.max(0,w.progress-before);
}
const MODELES_ETAPES={
  'Compte rendu de TP':['Relire le protocole et mes résultats','Introduction et objectif','Matériel et méthodes','Résultats et figures légendées','Interprétation et discussion','Conclusion et relecture'],
  'Compte rendu de TD':['Relire les documents','Analyser chaque document','Rédiger les réponses','Conclusion et relecture'],
  'Rapport':['Plan','Introduction','Développement','Conclusion et références','Relecture et mise en forme'],
  'Devoir maison':['Lire le sujet et les consignes','Répondre aux questions','Relecture'],
  'Exposé / présentation':['Recherches','Plan','Diapositives','Préparer l’oral','Répétition chronométrée'],
  'Analyse d’article':['Lire l’article','Analyser les figures','Rédiger la synthèse','Relecture'],
  'Dossier / projet':['Cadrer le sujet','Recherches','Rédaction','Références','Relecture'],
  'Autre':['Préparer','Réaliser','Relire']
};
const parseSteps=(text,old=[])=>String(text||'').split('\n').map(x=>x.trim()).filter(Boolean).map(t=>old.find(o=>o.text===t)||{id:uid(),text:t,done:false});
function dueLabel(w){
  if(w.status==='Rendu') return w.sentAt?`Rendu le ${fmtShort(w.sentAt)}`:'Rendu';
  const n=diffDays(today(),w.due);
  if(n<0||(n===0&&w.dueTime&&toMin(w.dueTime)<nowMin())) return 'Échéance passée';
  return n===0?'Aujourd’hui':n===1?'Demain':`Dans ${n} jours`;
}
const pendingWorks=()=>S.devoirs.filter(w=>w.status!=='Rendu').sort((a,b)=>(a.due+(a.dueTime||'24')).localeCompare(b.due+(b.dueTime||'24')));
function homeDevoirs(){
  const l=pendingWorks();
  return card('Travaux à rendre',l.length?`<ul class="plain">${l.slice(0,4).map(w=>`<li>${dot(subColor(w.subjectId))}<button type="button" class="link grow" data-act="editDevoir" data-id="${w.id}">${esc(w.title)}<small> · ${fmtShort(w.due)}${w.dueTime?' à '+w.dueTime:''} · ${devoirPct(w)} %</small></button><span class="left-days">${dueLabel(w)}</span></li>`).join('')}</ul>${l.length>4?btn(`Voir les ${l.length} travaux`,'go','sm ghost','data-v="devoirs"'):''}`:'<p class="muted">Aucun travail en attente.</p>',{action:btn('+ Travail','addDevoir','sm')});
}
function workCard(w){
  const pct=devoirPct(w), sent=w.status==='Rendu', st=w.steps||[], rem=devoirRemaining(w);
  const planned=sum(S.tasks.filter(t=>t.devoirId===w.id&&t.status==='à faire'&&t.date>=today()),t=>t.minutes);
  const spent=sum(S.sessions.filter(x=>x.devoirId===w.id),x=>x.minutes);
  return `<article class="card work" style="--c:${esc(subColor(w.subjectId))}"><div class="card-h"><h3>${esc(w.title)}</h3><span class="left-days">${dueLabel(w)}</span></div>
  <p class="muted">${dot(subColor(w.subjectId))} ${esc(subjectOf(S,w.subjectId)?.name||'Sans matière')} · ${esc(w.type)} · à rendre le ${fmtDate(w.due,{weekday:'short',day:'numeric',month:'long'})}${w.dueTime?' avant '+w.dueTime:''}</p>
  <p><span class="tag ${sent?'s6':''}">${w.status}</span> ${w.group?`<span class="tag">avec ${esc(w.group)}</span>`:''} ${w.weight?`<span class="tag">poids : ${esc(w.weight)}</span>`:''} ${sent&&w.grade!==''&&w.grade!=null?`<span class="tag">note : ${esc(w.grade)}/20</span>`:''}</p>
  ${bar(pct,subColor(w.subjectId))}<p class="muted"><b>${pct} %</b> accompli · ${dur(spent)} travaillées${sent?'':` · ${dur(rem)} estimées restantes · ${dur(planned)} au planning`}</p>
  ${st.length?`<ul class="steps">${st.map(z=>`<li class="${z.done?'done':''}"><button type="button" class="tick" role="checkbox" aria-checked="${!!z.done}" aria-label="${esc(z.text)}" data-act="stepToggle" data-id="${w.id}" data-s="${z.id}">${z.done?'♥':''}</button><span>${esc(z.text)}</span></li>`).join('')}</ul>`:''}
  ${w.instructions?`<details><summary>Consignes et notes</summary><p class="pre">${esc(w.instructions)}</p></details>`:''}
  ${w.where?`<p class="muted">Dépôt : ${esc(w.where)}</p>`:''}
  <div class="row">${sent?btn('Rouvrir','reopenDevoir','sm ghost',`data-id="${w.id}"`):btn('✓ Marquer comme rendu','sendDevoir','sm primary',`data-id="${w.id}"`)+btn('▶ Travailler','startDevoir','sm',`data-id="${w.id}"`)}${btn('Modifier','editDevoir','sm ghost',`data-id="${w.id}"`)}</div></article>`;
}
function viewDevoirs(){
  const pend=pendingWorks(), done=S.devoirs.filter(w=>w.status==='Rendu').sort((a,b)=>(b.sentAt||b.due).localeCompare(a.sentAt||a.due));
  const filter=UI.workTab||'pending', list=filter==='pending'?pend:done;
  return pageHead('Travaux à rendre','Comptes rendus, devoirs, rapports, exposés : tout au même endroit.',btn('+ Travail à rendre','addDevoir','primary'))+
  tabs([['pending',`En cours (${pend.length})`],['done',`Rendus (${done.length})`]],filter,'workTab')+
  (list.length?`<div class="grid-cards">${list.map(workCard).join('')}</div>`:empty(filter==='pending'?'Aucun travail en attente. Ajoute le prochain dès que tu le reçois.':'Tes travaux rendus apparaîtront ici.',filter==='pending'?btn('+ Ajouter un travail','addDevoir','primary'):''));
}
ACT.workTab=el=>{UI.workTab=el.dataset.v;render();};
const workFields=()=>[
  {n:'title',l:'Intitulé',req:true,ph:'Ex. : compte rendu du TP 2'},
  {n:'type',l:'Type de travail',t:'select',half:true,o:TYPES_DEVOIR},
  {n:'subjectId',l:'Matière',t:'select',half:true,o:[['','Sans matière'],...S.subjects.map(x=>[x.id,x.name])]},
  {n:'due',l:'Date limite',t:'date',half:true,req:true},{n:'dueTime',l:'Heure limite (facultatif)',t:'time',half:true},
  {n:'minutes',l:'Temps total estimé (min)',t:'number',half:true,min:10,max:6000,req:true},
  {n:'startDate',l:'Ne pas planifier avant (facultatif)',t:'date',half:true,help:'Ex. : après la séance de TP'},
  {n:'status',l:'Statut',t:'select',half:true,o:STATUTS_DEVOIR},
  {n:'progress',l:'Avancement (%)',t:'number',half:true,min:0,max:100},
  {n:'importance',l:'Importance',t:'scale'},
  {n:'stepsText',l:'Étapes, une par ligne (facultatif)',t:'textarea',rows:6},
  {n:'useModel',l:'Si la liste est vide, proposer les étapes habituelles pour ce type',t:'check'},
  {n:'instructions',l:'Consignes et notes',t:'textarea'},
  {n:'group',l:'Binôme ou groupe',half:true},{n:'weight',l:'Poids dans la note',half:true,ph:'Ex. : 20 %'},
  {n:'where',l:'Où le déposer',half:true,ph:'Ex. : Moodle'},{n:'grade',l:'Note obtenue (/20)',t:'number',half:true,min:0,max:20,step:'0.25'},
  {n:'replan',l:'Mettre le planning à jour (avec aperçu)',t:'check'}
];
function dropWorkTasks(s,id){ s.tasks=s.tasks.filter(t=>!(t.devoirId===id&&t.status==='à faire'&&t.date>=today())); }
function workModal(w,isNew){
  formModal(isNew?'Nouveau travail à rendre':'Modifier le travail',workFields(),{...w,stepsText:(w.steps||[]).map(z=>z.text).join('\n'),useModel:isNew,replan:true},v=>{
    if(isNew&&v.status!=='Rendu'&&v.due<today()) return 'La date limite est déjà passée.';
    if(v.startDate&&v.startDate>v.due) return 'La date de début suit la date limite.';
    const {stepsText,useModel,replan,...data}=v;
    data.steps=parseSteps(stepsText,w.steps);
    if(!data.steps.length&&useModel) data.steps=parseSteps(MODELES_ETAPES[data.type].join('\n'));
    data.progress=+data.progress||0;
    data.sentAt=data.status==='Rendu'?(w.sentAt||today()):'';
    const changed=isNew||['due','dueTime','minutes','startDate','status','progress','subjectId','title'].some(k=>String(w[k]??'')!==String(data[k]??''))||JSON.stringify(w.steps)!==JSON.stringify(data.steps);
    const oldTitle=w.title;
    closeModal();
    commit(isNew?'Travail à rendre ajouté':'Travail mis à jour',s=>{
      if(isNew) s.devoirs.push({id:w.id,...data}); else Object.assign(devoirOf(s,w.id),data);
      if(data.status==='Rendu') dropWorkTasks(s,w.id);
      // titre et matière répercutés sur les tâches déjà posées
      else if(!isNew&&oldTitle!==data.title) for(const t of s.tasks) if(t.devoirId===w.id&&t.status==='à faire') t.title=t.title.split(oldTitle).join(data.title);
      for(const t of s.tasks) if(t.devoirId===w.id&&t.status==='à faire') t.subjectId=data.subjectId;
    });
    if(replan&&changed&&data.status!=='Rendu') previewPlan({},'Voici comment répartir ce travail avant son échéance.');
    return false;
  },{extra:isNew?'':btn('Supprimer','delDevoir','danger',`data-id="${w.id}"`)});
}
ACT.addDevoir=el=>workModal({id:uid(),title:'',type:TYPES_DEVOIR[0],subjectId:'',due:el?.dataset.d||'',dueTime:'',minutes:'',status:'À faire',progress:0,importance:3,steps:[]},true);
ACT.editDevoir=el=>{ const w=devoirOf(S,el.dataset.id); if(w) workModal(w,false); };
ACT.delDevoir=el=>{ closeModal(); commit('Travail supprimé',s=>{ dropWorkTasks(s,el.dataset.id); s.devoirs=s.devoirs.filter(w=>w.id!==el.dataset.id); }); };
ACT.sendDevoir=el=>commit('Travail rendu, bravo ♡',s=>{ const w=devoirOf(s,el.dataset.id); w.previousStatus=w.status; w.status='Rendu'; w.sentAt=today(); dropWorkTasks(s,w.id); });
ACT.reopenDevoir=el=>{ commit('Travail rouvert',s=>{ const w=devoirOf(s,el.dataset.id); w.status=w.previousStatus&&w.previousStatus!=='Rendu'?w.previousStatus:'En cours'; w.sentAt=''; }); proposeReplan('Ce travail est de nouveau à faire.'); };
ACT.stepToggle=el=>commit('Étape mise à jour',s=>{ const w=devoirOf(s,el.dataset.id), z=w.steps.find(z=>z.id===el.dataset.s); z.done=!z.done; if(z.done&&w.status==='À faire') w.status='En cours'; },{quiet:true});

/* ===== PARAMÈTRES, CONFIGURATION INITIALE, SAUVEGARDE, NAVIGATION ===== */
const PLATFORM={claude:typeof window!=='undefined'&&!!window.claude?.use, downloads:null, db:null, uid:null, cloudMeta:undefined, update:null};
async function initPlatform(){
  if(!PLATFORM.claude) return;
  try{ const [dl,db,user]=await Promise.all(['downloads','db','user'].map(n=>window.claude.use(n)));
    PLATFORM.downloads=dl; PLATFORM.db=db; PLATFORM.uid=user?await user.id():null; render(); }catch(_){}
}
async function saveFile(filename,data,mime){
  if(PLATFORM.claude){
    if(!PLATFORM.downloads) return showText(filename,data);
    try{ await PLATFORM.downloads.save({filename,data}); toast('Fichier prêt ♡'); }
    catch(e){ if(e.code!=='declined') showText(filename,data); }
    return;
  }
  const blob=new Blob([data],{type:mime});
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(ios){ const file=new File([blob],filename,{type:mime}); if(navigator.canShare?.({files:[file]})){ try{ await navigator.share({files:[file]}); return; }catch(e){ if(e.name==='AbortError') return; } } }
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=filename; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
function showText(filename,data){
  if(typeof data!=='string') return toast('Le téléchargement de ce fichier n’est pas disponible dans cette vue.');
  openModal(filename,`<p>Téléchargement indisponible ici. Copie le contenu puis colle-le dans un fichier nommé « ${esc(filename)} ».</p><textarea id="rawtext" rows="10" readonly>${esc(data)}</textarea><button type="button" class="btn" data-act="copyRaw">Copier</button>`);
}
ACT.copyRaw=()=>{ const t=$('#rawtext'); navigator.clipboard.writeText(t.value).then(()=>toast('Copié.')).catch(()=>{t.select();toast('Texte sélectionné : copie-le.');}); };
const backupJSON=()=>JSON.stringify({...S,exportedAt:new Date().toISOString()},null,1);
ACT.exportJSON=()=>{ saveFile(`my-study-diary-sauvegarde-${today()}.json`,backupJSON(),'application/json'); S.lastExport=today(); persist(); };
ACT.exportCSV=()=>saveFile(`statistiques-${today()}.csv`,statsCSV(S,statSessions()),'text/csv;charset=utf-8');
ACT.exportPDF=()=>saveFile(`planning-${today()}.pdf`,buildPDF(planLines(S,today(),addDays(today(),29))),'application/pdf');
ACT.exportICS=()=>{ if(!S.events.length&&!S.subjects.some(x=>x.examDate)&&!S.devoirs.some(w=>w.status!=='Rendu')) return toast('Aucun événement à exporter.'); const ics=buildICS(S); if(PLATFORM.claude) showText('mon-agenda.ics',ics); else saveFile('mon-agenda.ics',ics,'text/calendar;charset=utf-8'); };
function printableHTML(){ const lines=planLines(S,today(),addDays(today(),29)); return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Planning</title><body style="font:13px/1.6 sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#4a2d38">${lines.map(l=>`<div style="white-space:pre-wrap;${l.b?'font-weight:700;':''}${l.sz>=13?'font-size:18px;color:#a8456a':''}">${esc(l.t)||'&nbsp;'}</div>`).join('')}</body></html>`; }
ACT.exportPrint=()=>{
  if(PLATFORM.claude) return saveFile(`planning-imprimable-${today()}.html`,printableHTML(),'text/html');
  const el=$('#print'); el.innerHTML=planLines(S,today(),addDays(today(),29)).map(l=>`<div class="${l.b?'pb':''}">${esc(l.t)||'&nbsp;'}</div>`).join(''); window.print();
};
async function restoreFrom(data,label){
  await snapshot('avant restauration');
  loadFailed=false; UNDO.push({label,before:JSON.stringify(S)}); S=data; S.timer=null; await persist(); render(); toast(label,true);
}
function importText(text){
  let data; try{ data=validateBackup(JSON.parse(text)); }catch(e){ return toast(e instanceof SyntaxError?'Fichier illisible : ce n’est pas du JSON valide.':e.message); }
  confirmBox('Importer cette sauvegarde',`Elle contient ${data.subjects.length} matière(s), ${data.notions.length} notion(s), ${data.devoirs.length} travail(aux) à rendre, ${data.sessions.length} session(s) et ${data.journal.length} page(s) de journal. Elle REMPLACE les données de cet appareil (une copie de sécurité est gardée).`,'Remplacer mes données',()=>restoreFrom(data,'Sauvegarde importée'));
}
ACT.pasteImport=()=>formModal('Coller une sauvegarde',[{n:'json',l:'Contenu JSON',t:'textarea',rows:8,req:true}],{},v=>{closeModal();importText(v.json);return false;});
ACT.restoreList=async()=>{ const l=((await Store.get('snapshots'))||[]).slice().reverse(); openModal('Copies de sécurité de cet appareil',l.length?`<ul class="plain">${l.map(x=>`<li><span class="grow">${new Date(x.at).toLocaleString('fr-FR',{timeZone:TZ})}<small> · ${x.reason}</small></span>${btn('Restaurer','restoreSnap','sm',`data-at="${x.at}"`)}</li>`).join('')}</ul>`:'<p>Aucune copie pour l’instant.</p>'); };
ACT.restoreSnap=async el=>{ const x=((await Store.get('snapshots'))||[]).find(x=>x.at===el.dataset.at); if(x) confirmBox('Restaurer cette copie','Tes données actuelles seront remplacées (elles sont copiées avant).','Restaurer',()=>restoreFrom(migrate(JSON.parse(x.data)),'Copie restaurée')); };
ACT.wipe=()=>formModal('Effacer toutes mes données',[{n:'ok',l:'Écris EFFACER pour confirmer',req:true}],{},v=>{ if(v.ok!=='EFFACER') return 'Le mot ne correspond pas.'; closeModal(); restoreFrom(defaultState(),'Données effacées'); return false; });

/* Copie cloud privée (version Claude uniquement) : envoi et récupération manuels */
const cloudRef=id=>PLATFORM.db.doc(`data/users/${PLATFORM.uid}/${id}`);
const cloudErr=e=>toast(e?.code==='quota_exceeded'?'Espace cloud plein.':'Le cloud ne répond pas ou n’est pas autorisé. Utilise l’export JSON.');
async function cloudMeta(){ const m=await cloudRef('meta').get(); return m.exists?m.data():null; }
ACT.cloudCheck=async()=>{ try{ PLATFORM.cloudMeta=await cloudMeta(); render(); }catch(e){ cloudErr(e); } };
ACT.cloudPush=async()=>{
  try{
    const meta=await cloudMeta();
    const doPush=async()=>{ try{
      toast('Envoi en cours…');
      const json=JSON.stringify({...S,timer:null}), parts=[]; for(let i=0;i<json.length;i+=60000) parts.push(json.slice(i,i+60000));
      const slot=meta?.slot==='a'?'b':'a', savedAt=new Date().toISOString();
      for(let i=0;i<parts.length;i++) await cloudRef(`${slot}-${i}`).set({v:parts[i],savedAt});
      const next={slot,count:parts.length,savedAt}; await cloudRef('meta').set(next);
      PLATFORM.cloudMeta=next; S.sync.lastCloud=savedAt; persist(); render(); toast('Copie envoyée dans ton cloud privé ♡');
    }catch(e){ cloudErr(e); } };
    if(meta&&meta.savedAt!==S.sync.lastCloud) confirmBox('Une autre copie existe',`Le cloud contient une copie du ${new Date(meta.savedAt).toLocaleString('fr-FR',{timeZone:TZ})} qui ne vient pas de la dernière synchronisation de cet appareil. L’envoyer écraserait cette copie. Si elle est plus récente, récupère-la plutôt.`,'Écraser la copie cloud',doPush); else doPush();
  }catch(e){ cloudErr(e); }
};
ACT.cloudPull=async()=>{
  try{
    const meta=await cloudMeta(); if(!meta) return toast('Aucune copie dans le cloud pour l’instant.');
    let json=''; for(let i=0;i<meta.count;i++){ const p=await cloudRef(`${meta.slot}-${i}`).get(); if(!p.exists||p.data().savedAt!==meta.savedAt) throw new Error('incomplet'); json+=p.data().v; }
    const data=validateBackup(JSON.parse(json)); data.sync={lastCloud:meta.savedAt};
    confirmBox('Récupérer la copie cloud',`Copie du ${new Date(meta.savedAt).toLocaleString('fr-FR',{timeZone:TZ})}. Elle remplace les données de cet appareil, qui sont d’abord copiées.`,'Récupérer',()=>restoreFrom(data,'Copie cloud récupérée'));
  }catch(e){ cloudErr(e); }
};

const profileFields=()=>[{n:'appName',l:'Nom de l’application',req:true},{n:'prenom',l:'Mon prénom (facultatif)'},{n:'objectifs',l:'Mes objectifs',t:'textarea'}];
const hoursFields=()=>[{n:'wake',l:'Réveil',t:'time',half:true},{n:'sleep',l:'Coucher',t:'time',half:true},
  {n:'w1',l:'Semaine : plage 1, début',t:'time',half:true},{n:'w2',l:'fin',t:'time',half:true},{n:'w3',l:'Semaine : plage 2, début',t:'time',half:true},{n:'w4',l:'fin',t:'time',half:true},{n:'w5',l:'Semaine : plage 3 (soir), début',t:'time',half:true},{n:'w6',l:'fin',t:'time',half:true},
  {n:'e1',l:'Week-end : plage 1, début',t:'time',half:true},{n:'e2',l:'fin',t:'time',half:true},{n:'e3',l:'Week-end : plage 2, début',t:'time',half:true},{n:'e4',l:'fin',t:'time',half:true},
  {n:'maxHours',l:'Maximum d’heures de révision par jour',t:'number',half:true,min:0.5,max:14,step:'0.5'},{n:'workDayPct',l:'Capacité les jours de travail salarié de 4 h ou plus (%)',t:'number',half:true,min:0,max:100},
  {n:'restDays',l:'Jours de repos souhaités',t:'multi',o:[1,2,3,4,5,6,0].map(i=>[i,JOURS[i]])},
  {n:'lightDay',l:'Journée allégée',t:'select',o:[['','Aucune'],...[1,2,3,4,5,6,0].map(i=>[i,JOURS[i]])]}];
const prefFields=()=>[{n:'rhythm',l:'Rythme',t:'select',o:Object.entries(RYTHMES).map(([k,v])=>[k,v.label])},{n:'blockMax',l:'Durée maximale d’un bloc (min)',t:'number',half:true,min:15,max:120},{n:'breakMin',l:'Pause entre deux blocs (min)',t:'number',half:true,min:0,max:60},
  {n:'bufferDays',l:'Marge avant examen sans nouvelle notion (jours)',t:'number',half:true,min:0,max:21},{n:'intervalsText',l:'Rappels espacés (jours)',half:true,help:'Jours après l’apprentissage, ex. : 1, 3, 7, 14, 30'},
  {n:'methods',l:'Méthodes actives préférées',t:'multi',o:METHODES.filter(m=>m!=='Lecture et compréhension'&&!METHODES_CATEGORIE.includes(m))},{n:'contraintes',l:'Mes contraintes personnelles (mémo)',t:'textarea',help:'Pour qu’une contrainte bloque des créneaux, ajoute-la comme événement.'},{n:'rewards',l:'Afficher les récompenses et célébrations',t:'check'}];
function settingsValues(){ const s=S.settings,w=s.windows,e=s.weekendWindows; return {...s,w1:w[0]?.start,w2:w[0]?.end,w3:w[1]?.start,w4:w[1]?.end,w5:w[2]?.start,w6:w[2]?.end,e1:e[0]?.start,e2:e[0]?.end,e3:e[1]?.start,e4:e[1]?.end,maxHours:s.maxPerDay/60,workDayPct:Math.round(s.workDayFactor*100),intervalsText:s.intervals.join(', ')}; }
function applySettings(v){
  const pairs=(keys)=>{const out=[];for(const [a,b] of keys){ if(v[a]&&v[b]){ if(v[b]<=v[a]) throw new Error('Une plage horaire finit avant de commencer.'); out.push({start:v[a],end:v[b]}); } else if(v[a]||v[b]) throw new Error('Une plage horaire est incomplète.'); } return out;};
  const p={...v};
  if('w1' in v){ if(v.sleep&&v.wake&&v.sleep<=v.wake) throw new Error('L’heure du coucher doit suivre celle du réveil (23:59 au plus tard).'); p.windows=pairs([['w1','w2'],['w3','w4'],['w5','w6']]); p.weekendWindows=pairs([['e1','e2'],['e3','e4']]); p.maxPerDay=Math.round((v.maxHours||4)*60); p.workDayFactor=(v.workDayPct===''?50:v.workDayPct)/100; p.restDays=v.restDays.map(Number); p.lightDay=v.lightDay===''?null:+v.lightDay; for(const k of ['w1','w2','w3','w4','w5','w6','e1','e2','e3','e4','maxHours','workDayPct']) delete p[k]; if(!p.wake) delete p.wake; if(!p.sleep) delete p.sleep; }
  if('intervalsText' in v){ const iv=v.intervalsText.split(/[,; ]+/).filter(Boolean).map(Number); if(!iv.length||iv.some(x=>!(x>=1&&x<=180))||iv.some((x,i)=>i&&x<=iv[i-1])) throw new Error('Les rappels doivent être des nombres de jours croissants.'); p.intervals=iv; delete p.intervalsText; for(const [k,d] of [['blockMax',50],['breakMin',10],['bufferDays',3]]) if(p[k]==='') p[k]=d; }
  return p;
}
function settingsForm(id,title,fields){ return card(title,`<form id="${id}" data-settings>${fieldsHTML(fields,settingsValues())}<button class="btn primary" type="submit">Enregistrer</button></form>`); }
function saveSettings(form){
  const fields={sf1:profileFields,sf2:hoursFields,sf3:prefFields}[form.id]();
  const v=readForm(form,fields); if(form.id==='sf1'&&!v.appName) return toast('Donne un nom à l’application.');
  let p; try{ p=applySettings(v); }catch(e){ return toast(e.message); }
  commit('Paramètres enregistrés',s=>Object.assign(s.settings,p));
  if(form.id!=='sf1') proposeReplan('Tes préférences ont changé.');
}
function viewParametres(){
  const cm=PLATFORM.cloudMeta, mode={indexeddb:'IndexedDB (stockage durable du navigateur)',localstorage:'stockage local de secours',memoire:'AUCUN stockage : les données seront perdues à la fermeture'}[Store.mode];
  const sync=PLATFORM.claude?(PLATFORM.db&&PLATFORM.uid?`<p>Copie privée dans ton compte Claude, rangée dans un espace personnel de cette page. <b>La synchronisation est manuelle :</b> « Envoyer » depuis un appareil, puis « Récupérer » sur l’autre. Rien ne fusionne : la copie récupérée remplace tout.</p><div class="row">${btn('⬆ Envoyer vers le cloud','cloudPush','primary')}${btn('⬇ Récupérer du cloud','cloudPull')}${btn('Voir la date de la copie','cloudCheck','ghost')}</div>${cm!==undefined?`<p class="muted">${cm?`Copie cloud du ${new Date(cm.savedAt).toLocaleString('fr-FR',{timeZone:TZ})}`:'Aucune copie cloud.'}</p>`:''}`:'<p class="muted">La copie cloud n’est pas disponible dans cette vue. Utilise l’export puis l’import JSON.</p>')
    :'<p><b>Aucune synchronisation automatique dans la version installée.</b> Chaque appareil garde ses données. Pour les transférer : « Exporter (JSON) » sur le premier, envoie le fichier par AirDrop ou Fichiers iCloud, puis « Importer » sur le second. L’import remplace, il ne fusionne pas.</p>';
  return pageHead('Paramètres','Tout se modifie à tout moment.',btn('Relancer la configuration guidée','restartOnb','ghost'))+
  card('Mes données',`<p>Stockage actuel : <b>${mode}</b>. Dernier export : ${S.lastExport?fmtDate(S.lastExport):'jamais'}.</p><p class="muted">Le navigateur peut effacer un stockage local (effacement des données, appareil perdu, longue inactivité dans Safari). Exporte une sauvegarde chaque semaine.</p><div class="row">${btn('Exporter (JSON)','exportJSON','primary')}<label class="btn" for="importFile">Importer une sauvegarde</label><input type="file" id="importFile" accept=".json,application/json" data-change="importFile" class="sr">${btn('Coller une sauvegarde','pasteImport','ghost')}${btn('Restaurer une copie','restoreList','ghost')}</div><div class="row">${btn('Statistiques (CSV)','exportCSV','ghost')}${btn('Planning (PDF)','exportPDF','ghost')}${btn('Planning imprimable','exportPrint','ghost')}${btn('Agenda (ICS)','exportICS','ghost')}</div>`,{cls:'sage'})+
  card('Entre mon iPhone et mon iPad',sync,{cls:'lilac'})+
  settingsForm('sf1','Mon profil',profileFields())+settingsForm('sf2','Horaires et disponibilités',hoursFields())+settingsForm('sf3','Préférences de révision',prefFields())+
  card('Confidentialité et limites',`<ul><li>Aucun traceur, aucune publicité, aucun envoi à une IA.</li><li>Tes données ne sont pas chiffrées sur l’appareil : protège-le par un code. Le fichier exporté est lisible par quiconque l’ouvre.</li><li>Pas de notifications ni d’alarme en arrière-plan.</li><li>L’assistant fonctionne par règles.</li></ul><div class="row">${btn('Effacer toutes mes données','wipe','danger')}</div><p class="muted">Version 1.3 · format de données ${SCHEMA}</p>`);
}

/* ----- configuration guidée ----- */
const ONB=['Bienvenue','Mes matières','Mes disponibilités','Mon travail','Mes préférences'];
function viewOnboarding(){
  const i=UI.onb; let body='';
  if(i===0) body=`<p>Quelques questions pour préparer ton espace. Tu peux tout passer et compléter plus tard.</p><form id="onbForm">${fieldsHTML(profileFields(),settingsValues())}</form><p class="muted">Tu as déjà une sauvegarde ?</p><label class="btn sm ghost" for="importFile">Importer une sauvegarde</label><input type="file" id="importFile" accept=".json,application/json" data-change="importFile" class="sr">`;
  if(i===1) body=`<p>Ajoute tes UE avec les dates, coefficients et objectifs que tu connais. Aucune date n’est inventée.</p><ul class="plain">${S.subjects.map(x=>`<li>${dot(x.color)}<span class="grow">${esc(x.name)}<small> · ${x.examDate?fmtShort(x.examDate):'date à venir'}</small></span>${btn('Modifier','editSubject','sm ghost',`data-id="${x.id}"`)}</li>`).join('')}</ul>${btn('+ Ajouter une matière','addSubject','primary')}`;
  if(i===2) body=`<p>Les valeurs pré-remplies sont des réglages de départ. Adapte-les à ta vie.</p><form id="onbForm">${fieldsHTML(hoursFields(),settingsValues())}</form>`;
  if(i===3) body=`<p>Si tu travailles certains week-ends, indique le premier samedi connu. Chaque date restera modifiable. Cours, rendez-vous et trajets s’ajoutent ensuite dans le calendrier.</p><p>${S.events.length} événement(s) enregistré(s).</p><div class="row">${btn('+ Week-ends travaillés','addWeekend','primary')}${btn('+ Autre événement ou contrainte','addEvent')}</div>`;
  if(i===4) body=`<form id="onbForm">${fieldsHTML(prefFields(),settingsValues())}</form>`;
  return `<div class="onb"><div class="hero"><div class="hero-bow">${ICON.bow}</div><h1>${esc(S.settings.appName)}</h1><p>Étape ${i+1} sur ${ONB.length} · ${ONB[i]}</p>${bar((i+1)/ONB.length*100)}</div>${card(ONB[i],body)}<div class="row between">${i?btn('‹ Retour','onbBack','ghost'):'<span></span>'}<div class="row">${btn('Tout passer','onbDone','ghost')}${btn('Passer cette étape','onbSkip','ghost')}${btn(i===ONB.length-1?'Terminer':'Continuer','onbNext','primary')}</div></div></div>`;
}
const onbFinish=()=>{S.settings.onboarded=true;persist();UI.onb=0;go('accueil');};
const onbAdvance=()=>{ if(UI.onb>=ONB.length-1) onbFinish(); else { UI.onb++; render(); scrollTo(0,0); } };
ACT.onbNext=()=>{
  const form=$('#onbForm');
  if(form){ const fields=[profileFields,null,hoursFields,null,prefFields][UI.onb](); try{ const v=readForm(form,fields); if(UI.onb===0&&!v.appName) v.appName='My Study Diary'; Object.assign(S.settings,applySettings(v)); persist(); }catch(e){ return toast(e.message); } }
  onbAdvance();
};
ACT.onbSkip=onbAdvance; ACT.onbBack=()=>{UI.onb--;render();}; ACT.onbDone=onbFinish;
ACT.restartOnb=()=>{S.settings.onboarded=false;UI.onb=0;persist();render();scrollTo(0,0);};

/* ----- navigation ----- */
const VIEWS={accueil:['Accueil','home',viewAccueil],planning:['Mon planning','cal',viewPlanning],matieres:['Mes matières','book',viewMatieres],notions:['Notions, TD, TP','leaf',viewNotions],todo:['To-do list','list',viewTodo],devoirs:['Travaux à rendre','file',viewDevoirs],chrono:['Chronomètre','clock',viewChrono],humeur:['Mood tracker','heart',viewHumeur],journal:['Journal personnel','pen',viewJournal],bilan:['Bilan du jour','moon',viewBilan],stats:['Statistiques','chart',viewStats],assistant:['Assistant','spark',viewAssistant],recompenses:['Récompenses','star',viewRecompenses],parametres:['Paramètres','gear',viewParametres]};
let VIEW='accueil';
const currentView=()=>VIEW;
function go(v){ closeModal(); VIEW=VIEWS[v]?v:'accueil'; try{ if(location.hash.slice(1)!==VIEW) history.replaceState(null,'','#'+VIEW); }catch(_){} render(); scrollTo(0,0); }
ACT.go=el=>go(el.dataset.v);
ACT.more=()=>openModal('Tout mon espace',`<div class="quick all">${Object.entries(VIEWS).map(([k,[l,i]])=>`<button type="button" data-act="go" data-v="${k}">${svg(i)}<span>${l}</span></button>`).join('')}</div>`);
ACT.undo=undo; ACT.close=closeModal;
ACT.reload=()=>PLATFORM.update?.postMessage('SKIP_WAITING');
function navHTML(){
  const item=(k,short)=>`<button type="button" data-act="go" data-v="${k}" ${VIEW===k?'aria-current="page"':''}>${svg(VIEWS[k][1])}<span>${short||VIEWS[k][0]}</span></button>`;
  return {side:`<div class="brand">${ICON.bow}<b>${esc(S.settings.appName)}</b></div>${Object.keys(VIEWS).map(k=>item(k)).join('')}`,
    bottom:item('accueil')+item('planning','Planning')+item('todo','To-do')+item('chrono','Chrono')+`<button type="button" data-act="more" ${['accueil','planning','todo','chrono'].includes(VIEW)?'':'aria-current="page"'}>${svg('more')}<span>Plus</span></button>`};
}
function render(){
  const root=$('#view'); if(!root) return;
  const ob=!S.settings.onboarded;
  document.body.classList.toggle('onboarding',ob);
  const nav=navHTML(); $('#side').innerHTML=nav.side; $('#bottom').innerHTML=nav.bottom;
  const focus=document.activeElement?.id, y=scrollY;
  root.innerHTML=(loadFailed?'<p class="note">⚠️ Tes données enregistrées n’ont pas pu être lues. Rien ne sera écrasé. Ferme puis rouvre l’application, ou importe une sauvegarde dans les Paramètres.</p>':'')+
    (Store.mode==='memoire'?'<p class="note">⚠️ Ce navigateur bloque le stockage (navigation privée ?). Tes saisies ne seront pas conservées.</p>':'')+
    (saveError?'<p class="note">⚠️ Le dernier enregistrement a échoué. Exporte une sauvegarde.</p>':'')+
    (PLATFORM.update?`<p class="note">Une mise à jour est prête. Tes données sont conservées. ${btn('Mettre à jour','reload','sm')}</p>`:'')+
    (ob?viewOnboarding():VIEWS[VIEW][2]())+
    (S.timer&&VIEW!=='chrono'&&!ob?'<button type="button" class="tfloat" id="tchip" data-act="go" data-v="chrono">⏱</button>':'');
  if(focus&&$('#'+focus)&&$('#modal').hidden) $('#'+focus).focus({preventScroll:true});
  scrollTo(0,y); tick(); if(!ob) checkCelebrations();
}
const CHANGE={todoDate:v=>{UI.todoDate=v||null;},planDate:v=>{UI.planDate=v||null;},nsub:v=>{UI.notionFilter.subject=v;},nstat:v=>{UI.notionFilter.status=v;},moodDate:v=>{UI.moodDate=v&&v<=today()?v:null;},bilanDate:v=>{UI.bilanDate=v&&v<=today()?v:null;},sper:v=>{UI.stats.period=v;},ssub:v=>{UI.stats.subject=v;},sfrom:v=>{UI.stats.from=v;},sto:v=>{UI.stats.to=v;}};
function wire(){
  let lastRadio=null;
  document.addEventListener('pointerdown',e=>{ const l=e.target.closest('.scale label'); const i=l?.querySelector('input'); lastRadio=i?.checked?i:null; });
  document.addEventListener('click',e=>{
    const i=e.target.closest('.scale label input'); if(i&&i===lastRadio){ i.checked=false; lastRadio=null; }
    const tip=e.target.closest('[data-tip]'); if(tip) toast(tip.dataset.tip);
    const el=e.target.closest('[data-act]'); if(el&&ACT[el.dataset.act]) ACT[el.dataset.act](el);
    if(e.target.id==='modal') { if(!modalDirty) closeModal(); }
  });
  document.addEventListener('change',e=>{
    const t=e.target, k=t.dataset.change;
    if(t.closest('#modal')) modalDirty=true;
    if(k==='importFile'){ const f=t.files[0]; if(f) f.text().then(importText); t.value=''; return; }
    if(k&&CHANGE[k]){ CHANGE[k](t.value); render(); }
    if(t.id==='f_csub'){ const p=chronoRead(); p.notionId=''; p.taskId=''; render(); }
  });
  document.addEventListener('input',e=>{
    const k=e.target.dataset.input, v=e.target.value;
    if(e.target.closest('#modal')) modalDirty=true;
    if(k==='nq'){ UI.notionFilter.q=v; $('#nlist').innerHTML=notionCards(); }
    if(k==='jq'){ UI.journalQ=v; $('#jlist').innerHTML=journalList(); }
    if(k==='atext') UI.assistantText=v;
  });
  document.addEventListener('submit',e=>{
    e.preventDefault(); const f=e.target;
    if(f.id==='mform'){ if(modalSubmit){ const r=modalSubmit(f); if(typeof r==='string'){ const m=$('#merr'); m.textContent=r; m.hidden=false; m.scrollIntoView({block:'nearest'}); } } }
    else if(f.id==='moodForm') saveMood(f);
    else if(f.id==='bilanForm') saveBilan(f);
    else if(f.hasAttribute('data-settings')) saveSettings(f);
    else if(f.id==='onbForm') ACT.onbNext();
  });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!$('#modal').hidden) closeModal(); });
  window.addEventListener('hashchange',()=>{ const h=location.hash.slice(1); if(VIEWS[h]&&h!==VIEW) go(h); });
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden){ tick(); if(wire.day!==today()){ wire.day=today(); snapshot('quotidienne'); if($('#modal').hidden) render(); } } });
  setInterval(tick,500); wire.day=today();
}
function registerSW(){
  if(PLATFORM.claude||!('serviceWorker' in navigator)||!/^https?:$/.test(location.protocol)) return;
  navigator.serviceWorker.register('sw.js').then(reg=>{
    const ready=w=>{ if(w&&navigator.serviceWorker.controller){ PLATFORM.update=w; render(); } };
    ready(reg.waiting);
    reg.addEventListener('updatefound',()=>{ const w=reg.installing; w.addEventListener('statechange',()=>{ if(w.state==='installed') ready(w); }); });
  }).catch(()=>{});
  let reloaded=false, had=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(had&&!reloaded){ reloaded=true; location.reload(); } had=true; });
}
async function boot(){
  wire();
  await loadState();
  const h=location.hash.slice(1); if(VIEWS[h]) VIEW=h;
  render(); initPlatform(); registerSW();
}
boot();
