/* XPlain Frequencies — original procedural ambient, no API or audio downloads. */
(() => {
  'use strict';
  const ENABLE_DEVELOPMENT_TAPE = true; // Set false after release.
  const script = document.currentScript;
  const base = script?.src || document.baseURI;
  const css = document.createElement('link'); css.rel='stylesheet'; css.href=new URL('./frequencies.css?v=0213',base).href;
  document.head.append(css);
  const TRACKS = [
    {title:'The Unseen Signal', root:38, mode:[0,3,7,10], melody:[0,7,14,10,3,12,7,15], tempo:1.8, color:.22},
    {title:'Classified', root:36, mode:[0,3,7,11], melody:[0,3,10,7,12,15,7,11], tempo:2.1, color:.14},
    {title:'Beyond the Surface', root:41, mode:[0,5,7,10], melody:[0,12,10,17,7,5,19,12], tempo:2.4, color:.30},
    {title:'Unknown Origin', root:33, mode:[0,3,8,10], melody:[0,8,15,12,3,10,20,8], tempo:1.95, color:.18},
    {title:'The Last Evidence', root:43, mode:[0,3,7,12], melody:[0,7,15,12,10,19,3,7], tempo:2.25, color:.25},
    {title:'Dead Channel', root:35, mode:[0,3,6,10], melody:[0,6,13,10,3,18,6,15], tempo:2.65, color:0.12},
    {title:'Residual Memory', root:40, mode:[0,3,7,14], melody:[7,14,19,15,12,3,7,17], tempo:2.3, color:0.26},
    {title:'The Quiet Archive', root:37, mode:[0,5,7,12], melody:[0,5,12,19,14,7,17,5], tempo:2.8, color:0.20},
    {title:'Black Box', root:34, mode:[0,3,7,11], melody:[0,11,7,15,2,14,10,3], tempo:1.75, color:0.13},
    {title:'Echo Protocol', root:42, mode:[0,3,7,10], melody:[0,12,7,19,15,10,17,3], tempo:1.65, color:0.24},
    {title:'No Witness', root:32, mode:[0,3,8,11], melody:[0,3,11,20,8,15,12,7], tempo:2.55, color:0.10},
    {title:'Parallel Trace', root:39, mode:[0,2,7,9], melody:[2,7,14,21,9,16,12,7], tempo:1.7, color:0.29},
    {title:'Encrypted Silence', root:36, mode:[0,5,8,10], melody:[0,8,17,10,5,12,20,15], tempo:2.7, color:0.16},
    {title:'Cold Transmission', root:44, mode:[0,3,6,9], melody:[0,9,15,18,6,12,3,21], tempo:2.0, color:0.19},
    {title:'Midnight Relay', root:38, mode:[0,3,7,9], melody:[3,12,17,9,7,15,21,0], tempo:1.55, color:0.28},
    {title:'The Hidden Layer', root:41, mode:[0,3,8,12], melody:[0,8,12,20,15,3,10,17], tempo:2.45, color:0.21},
    {title:'Signal from Nowhere', root:33, mode:[0,2,7,10], melody:[0,14,7,22,10,17,2,12], tempo:2.85, color:0.18},
    {title:'After the Incident', root:40, mode:[0,3,7,11], melody:[7,11,15,19,12,7,3,0], tempo:2.5, color:0.23},
    {title:'Through the Static', root:37, mode:[0,3,6,12], melody:[0,6,12,18,15,9,3,10], tempo:1.9, color:0.17},
    {title:'Case Unresolved', root:43, mode:[0,5,7,14], melody:[0,7,14,19,17,12,5,2], tempo:2.6, color:0.25}
  ];
  const DURATION=144;
  const icons={play:'<path d="M6 3l12 9-12 9z" fill="currentColor" stroke="none"/>',pause:'<path d="M9 4v16M15 4v16" stroke-width="2.5"/>',prev:'<path d="M6 5v14m12-14-10 7 10 7z"/>',next:'<path d="M18 5v14M6 5l10 7-10 7z"/>',volume:'<path d="M3 9v6h4l5 4V5L7 9H3zm13-1a6 6 0 010 8m3-11a10 10 0 010 14"/>'};
  const svg=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[n]}</svg>`;
  const fmt=s=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`;
  function init(){
    const hero=document.querySelector('.hero .hero-copy'), ticker=document.querySelector('.ticker');
    if(!hero || document.querySelector('.xpf-player'))return;
    const player=document.createElement('section');player.className='xpf-player';player.dataset.playing='false';player.setAttribute('aria-label','XPlain Frequencies');
    player.innerHTML=`<div class="xpf-top"><strong>◉ XPLAIN / FREQUENCIES</strong><span class="xpf-status">STANDBY</span></div><div class="xpf-controls"><button type="button" class="xpf-prev" aria-label="Previous track">${svg('prev')}</button><button type="button" class="xpf-play" aria-label="Play">${svg('play')}</button><button type="button" class="xpf-next" aria-label="Next track">${svg('next')}</button><div class="xpf-track"><span class="xpf-title"></span><span class="xpf-index"></span></div><div class="xpf-wave" aria-hidden="true">${Array.from({length:23},(_,i)=>`<i style="--h:${5+Math.round(24*Math.abs(Math.sin(i*1.71)*Math.cos(i*.31)))}px;--d:${-i*.073}s"></i>`).join('')}</div></div><div class="xpf-bottom"><span class="xpf-time">00:00</span><input class="xpf-progress" type="range" min="0" max="144" step="0.1" value="0" aria-label="Seek track"><span>${fmt(DURATION)}</span><label class="xpf-volume">${svg('volume')}<input type="range" min="0" max="100" value="42" aria-label="Volume"></label></div><div class="xpf-error" role="status" hidden></div>`;
    (hero.querySelector('.principles')||hero.lastElementChild)?.after(player);
    let tape=null;
    if(ticker&&ENABLE_DEVELOPMENT_TAPE){tape=document.createElement('div');tape.className='xpf-tape';tape.setAttribute('aria-label','Product in development');const group='<div class="xpf-tape-group"><span class="xpf-stripes"></span><span>PRODUCT IN DEVELOPMENT</span><b>✳</b><span>DO NOT CROSS</span><b>✳</b><span>INVESTIGATION IN PROGRESS</span><span class="xpf-stripes"></span><span>PRODUCT IN DEVELOPMENT</span><b>✳</b><span>DO NOT CROSS</span><b>✳</b><span>INVESTIGATION IN PROGRESS</span></div>';tape.innerHTML=`<div class="xpf-tape-track" aria-hidden="true">${group}${group}</div><button type="button" class="xpf-tape-toggle" aria-label="Pause warning tape" aria-pressed="false">Ⅱ</button>`;ticker.after(tape);tape.querySelector('button').addEventListener('click',e=>{const paused=tape.dataset.paused!=='true';tape.dataset.paused=String(paused);e.currentTarget.textContent=paused?'▶':'Ⅱ';e.currentTarget.setAttribute('aria-pressed',String(paused));e.currentTarget.setAttribute('aria-label',paused?'Resume warning tape':'Pause warning tape');});}
    const q=s=>player.querySelector(s), play=q('.xpf-play'), volume=q('.xpf-volume input'), error=q('.xpf-error');
    let index=0, ctx=null, master=null, impulse=null, bus=null, playing=false, busy=false, elapsed=0, epoch=0, cursor=0, timer=null, voices=new Set(), operation=0, score;
    const ru=()=>document.documentElement.lang.toLowerCase().startsWith('ru');
    function render(){q('.xpf-title').textContent=TRACKS[index].title;q('.xpf-index').textContent=`${String(index+1).padStart(2,'0')} / ${String(TRACKS.length).padStart(2,'0')} · ${ru()?'АМБИЕНТ':'AMBIENT'}`;q('.xpf-status').textContent=playing?(ru()?'В ЭФИРЕ':'ON AIR'):(ru()?'ОЖИДАНИЕ':'STANDBY');player.dataset.playing=String(playing);play.innerHTML=svg(playing?'pause':'play');play.setAttribute('aria-label',playing?(ru()?'Пауза':'Pause'):(ru()?'Воспроизвести':'Play'));q('.xpf-prev').setAttribute('aria-label',ru()?'Предыдущий трек':'Previous track');q('.xpf-next').setAttribute('aria-label',ru()?'Следующий трек':'Next track');volume.setAttribute('aria-label',ru()?'Громкость':'Volume');const t=currentPosition();q('.xpf-time').textContent=fmt(t);const r=q('.xpf-progress');r.value=String(t);r.style.setProperty('--xpf-progress',`${100*t/DURATION}%`);r.setAttribute('aria-label',ru()?'Перемотка трека':'Seek track');r.setAttribute('aria-valuetext',`${fmt(t)} / ${fmt(DURATION)}`);}
    // A deterministic score per track. Different arrangements, instruments,
    // harmonic progressions and rhythmic motifs; seek rebuilds active notes.
    const arrangements = [
      ['signal',  2.4,[0,-2,3,0], [0,2,5,7], 0.80, 0.58],
      ['noir',    0.66,[0,3,-2,5], [0,3,6,9,11], 0.65, 0.40],
      ['orbit',   3.0,[0,5,2,7], [0,3,6], 0.95, 0.72],
      ['drone',   4.0,[0,-1,4,-3], [1,5], 0.55, 0.64],
      ['piano',   1.12,[0,3,5,-2], [0,1,4,6,9], 0.75, 0.52],
      ['radio',   0.42,[0,0,-1,3], [0,4,7,12,15], 0.52, 0.26],
      ['glass',   1.42,[0,5,-2,3], [0,3,5,8,11], 0.9, 0.65],
      ['piano',   2.15,[0,-3,5,2], [0,3,7], 0.52, 0.79],
      ['pulse',   0.50,[0,-2,-3,1], [0,2,3,6], 0.8, 0.29],
      ['echo',    0.77,[0,7,3,-2], [0,3,7,10,14], 0.74, 0.52],
      ['drone',   5.0,[0,-5,1,-2], [0,7], 0.7, 0.42],
      ['sequence',0.34,[0,2,5,7], [0,1,2,4,6,7,10,12,14], 0.62, 0.32],
      ['choir',   3.1,[0,3,-4,1], [0,5,7], 0.9, 0.79],
      ['radio',   0.82,[0,3,-3,6], [0,2,6,10], 0.64, 0.48],
      ['noir',    0.45,[0,5,3,-2], [0,2,5,7,10,13], 0.78, 0.28],
      ['strings', 1.8,[0,5,3,7], [0,4,6], 0.87, 0.65],
      ['orbit',   4.2,[0,2,-5,5], [1,4,7], 0.70, 0.86],
      ['piano',   1.6,[0,-2,-5,3], [0,2,5,7,10], 0.6, 0.56],
      ['pulse',   0.31,[0,1,-3,6], [0,3,4,7,11,15], 0.6, 0.34],
      ['choir',   2.5,[0,5,-2,2], [0,2,6], 0.78, 0.74]
    ];
    const instruments={
      pad:{partials:[['sine',1,1,-6],['triangle',1,.24,7],['sine',2,.12,2]],attack:2.4,release:2.5,sustain:.72,cut:1450},
      string:{partials:[['sawtooth',1,.33,-8],['triangle',1,.65,7],['sine',2,.15,0]],attack:1.7,release:2.1,sustain:.78,cut:950},
      choir:{partials:[['sine',1,1,-4],['triangle',2,.23,5],['sine',3,.18,0]],attack:3.0,release:2.5,sustain:.77,cut:2100},
      bass:{partials:[['sine',1,1,0],['triangle',2,.12,0]],attack:.28,release:.85,sustain:.72,cut:550},
      pluck:{partials:[['triangle',1,1,0],['sine',2,.30,0],['sine',3,.10,0]],attack:.013,release:.7,sustain:.13,cut:2300},
      piano:{partials:[['triangle',1,.82,0],['sine',2,.42,1],['sine',3,.18,-2],['sine',4.01,.09,0]],attack:.009,release:1.1,sustain:.14,cut:2800},
      bell:{partials:[['sine',1,1,0],['sine',2.01,.23,0],['sine',2.76,.17,0],['sine',4.08,.08,0]],attack:.025,release:1.5,sustain:.19,cut:3200},
      radio:{partials:[['triangle',1,.85,0],['sine',2.02,.18,0],['sine',3.01,.1,0]],attack:.05,release:.22,sustain:.3,cut:1250},
      pulse:{partials:[['triangle',1,1,0],['sine',.5,.35,0]],attack:.018,release:.22,sustain:.14,cut:750}
    };
    const hz=m=>440*2**((m-69)/12);
    function makeScore(id){
      const t=TRACKS[id], [style,beat,progression,pattern,density,space]=arrangements[id];
      const events=[];
      const add=(at,len,midi,amp,kind,pan=0)=>{
        if(at>=DURATION||len<.03)return;
        events.push({at,len:Math.min(len,DURATION-at),midi,amp,kind,pan});
      };
      // Vary bar length, voicings and motif density by arrangement.
      const barBeats=['noir','echo','sequence','radio','pulse'].includes(style)?16:style==='piano'||style==='glass'?12:8;
      const barTime=beat*barBeats;
      const sustained=['orbit','drone','choir','strings','signal'].includes(style);
      for(let bar=0;bar*barTime<DURATION;bar++){
        const at=bar*barTime, root=t.root+progression[bar%progression.length];
        const section=Math.floor(at/36);
        const bed=style==='choir'?'choir':style==='strings'||style==='drone'?'string':'pad';
        // Harmonies and bass differ between percussion-led and floating tracks.
        const chord=t.mode;
        if(sustained||style==='piano'||style==='glass'||style==='echo'){
          chord.forEach((v,j)=>add(at,barTime*(sustained?1.12:.94),root+v+(j===0?0:12),(.022+j*.001)*density,bed,(j-1.5)*.27));
          if(style!=='glass')add(at,barTime*.95,root-12,.037*density,'bass',0);
        }else{
          add(at,barTime*.88,root+12,.017,'pad',-.25);
          add(at,barTime*.88,root+chord[1]+12,.015,'pad',.25);
        }
        for(let b=0;b<barBeats;b++){
          const pos=at+b*beat;
          const motif=(b+bar*(id%3+1)+section*2)%t.melody.length;
          const pitch=root+24+t.melody[motif]+(section===2&&id%3===0?12:0);
          const pan=(b%2?1:-1)*(.22+.05*(id%4));
          const hit=pattern.includes(b);
          switch(style){
            case 'signal': if(hit){add(pos,beat*1.9,pitch,.037,'bell',pan);if(b===5)add(pos+.4,beat*1.2,pitch-12,.013,'radio',-pan);} break;
            case 'noir': if(b%4===0||b===10)add(pos,beat*2.1,root-5+(b===10?7:0),.06,'pulse');if(hit)add(pos,beat*2.4,pitch-12,.055,'piano',pan);break;
            case 'orbit': if(hit)add(pos,beat*2.6,pitch+5,.032,'bell',pan);if(b===4)add(pos,beat*3,root+19,.019,'choir',-.4);break;
            case 'drone': if(hit)add(pos,beat*3.1,root+12+t.melody[motif]%12,.028,'string',pan);break;
            case 'piano': if(hit){add(pos,beat*3,pitch-7,.072*density,'piano',pan);if(b===0||b===6)add(pos+.12,beat*2.8,root+7,.045,'piano',-.15);}break;
            case 'radio': if(hit){add(pos,beat*.75,pitch,.044,'radio',pan);if((b+bar)%3===0)add(pos+.13,beat*.65,pitch+12,.024,'radio',-pan);}if(b%4===0)add(pos,beat*1.4,root-7,.045,'pulse');break;
            case 'glass': if(hit){add(pos,beat*2.2,pitch+12,.043,'bell',pan);add(pos+.21,beat*1.6,pitch+7,.017,'bell',-pan);}break;
            case 'pulse': if(b%2===0)add(pos,beat*.92,root-5+(b%8===6?7:0),.065,'pulse');if(hit)add(pos,beat*1.5,pitch-12,.035,'pluck',pan);break;
            case 'echo': if(hit){add(pos,beat*2.1,pitch,.053,'pluck',pan);add(pos+beat*.72,beat*2,pitch,.021,'pluck',-pan);add(pos+beat*1.45,beat*1.4,pitch,.009,'pluck',pan);}break;
            case 'sequence': if(hit)add(pos,beat*1.7,root+12+chord[(b+bar)%chord.length]+(b%4===2?12:0),.045,'pluck',pan);if(b%4===0)add(pos,beat*2,root-7,.046,'pulse');break;
            case 'choir': if(hit)add(pos,beat*3.1,pitch-12,.028,'choir',pan);break;
            case 'strings': if(hit)add(pos,beat*2.5,pitch-5,.044,'string',pan);if(b===7)add(pos,beat*1.9,pitch,.021,'bell',.3);break;
          }
        }
      }
      // Gentle overall fade, including at the end of each composition.
      for(const e of events){e.amp*=Math.min(1,.50+e.at/6,Math.max(.20,(DURATION-e.at)/9));}
      events.sort((a,b)=>a.at-b.at);
      return {events,space,style};
    }
    function createAudio(){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)throw Error('Web Audio unavailable');
      ctx=new AC();master=ctx.createGain();master.gain.value=(Number(volume.value)/100)**1.6*.85;
      const comp=ctx.createDynamicsCompressor();comp.threshold.value=-21;comp.knee.value=20;comp.ratio.value=5;master.connect(comp).connect(ctx.destination);
      const len=Math.floor(ctx.sampleRate*3.2); impulse=ctx.createBuffer(2,len,ctx.sampleRate);
      // Seeded stereo reverb, no network requests or external recordings.
      let seed=195337;for(let ch=0;ch<2;ch++){const a=impulse.getChannelData(ch);for(let i=0;i<len;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;a[i]=(seed/2147483648-1)*Math.pow(1-i/len,3.1)*.6;}}
    }
    function makeBus(){
      const input=ctx.createGain(), dry=ctx.createGain(), wet=ctx.createGain(), conv=ctx.createConvolver(), out=ctx.createGain();
      dry.gain.value=.94;wet.gain.value=score.space*.46;conv.buffer=impulse;
      input.connect(dry).connect(out);input.connect(conv).connect(wet).connect(out);out.connect(master);
      const now=ctx.currentTime;out.gain.setValueAtTime(.0001,now);out.gain.linearRampToValueAtTime(1,now+.06);
      return {input,dry,wet,conv,out};
    }
    function disposeBus(){
      if(!bus)return;const old=bus;bus=null;
      try{const now=ctx.currentTime;old.out.gain.cancelScheduledValues(now);old.out.gain.setTargetAtTime(.00001,now,.015);}catch{}
      setTimeout(()=>{for(const node of Object.values(old)){try{node.disconnect();}catch{}}},120);
    }
    function voice(e, start, offset=0){
      const ins=instruments[e.kind], len=e.len;
      if(offset>=len-.012||!bus)return;
      const attack=Math.min(ins.attack,len*.32), release=Math.min(ins.release,len*.45), decay=Math.min(.7,len*.23), releaseAt=Math.max(attack+decay,len-release);
      const points=[[0,.00001],[attack,1],[Math.min(attack+decay,releaseAt),ins.sustain],[releaseAt,ins.sustain],[len,.00001]];
      function level(t){for(let i=1;i<points.length;i++){const [a,x]=points[i-1], [b,y]=points[i];if(t<=b)return b===a?y:x+(y-x)*(t-a)/(b-a);}return .00001;}
      const g=ctx.createGain(),f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=ins.cut;f.Q.value=.35;g.connect(f);
      let pan=null;if(ctx.createStereoPanner){pan=ctx.createStereoPanner();pan.pan.value=e.pan;f.connect(pan).connect(bus.input);}else f.connect(bus.input);
      const env=g.gain;env.setValueAtTime(Math.max(.000001,e.amp*level(offset)),start);
      for(const [t,v] of points)if(t>offset)env.linearRampToValueAtTime(Math.max(.000001,e.amp*v),start+t-offset);
      const oscillators=[];const nodes=[g,f];if(pan)nodes.push(pan);
      for(const [type,ratio,amp,detune] of ins.partials){const osc=ctx.createOscillator(),partial=ctx.createGain();osc.type=type;osc.frequency.value=Math.min(ctx.sampleRate/2-100,hz(e.midi)*ratio);osc.detune.value=detune;partial.gain.value=amp;osc.connect(partial).connect(g);oscillators.push(osc);nodes.push(osc,partial);}
      const entry={oscillators,nodes};voices.add(entry);let remaining=oscillators.length;
      for(const osc of oscillators){osc.onended=()=>{if(--remaining===0){voices.delete(entry);for(const node of nodes){try{node.disconnect();}catch{}}}};osc.start(start);osc.stop(start+len-offset+.02);}
    }
    function killVoices(){for(const v of voices){for(const osc of v.oscillators){try{osc.onended=null;osc.stop();}catch{}}for(const node of v.nodes){try{node.disconnect();}catch{}}}voices.clear();}
    function stopTimer(){if(timer!==null){clearInterval(timer);timer=null;}}
    function currentPosition(){return Math.min(DURATION,Math.max(0,playing&&ctx?elapsed+Math.max(0,ctx.currentTime-epoch):elapsed));}
    function prepareTransport(){
      stopTimer();disposeBus();killVoices();bus=makeBus();epoch=ctx.currentTime+.035;cursor=0;
      while(cursor<score.events.length&&score.events[cursor].at<elapsed){const e=score.events[cursor++];if(e.at+e.len>elapsed+.025)voice(e,epoch,elapsed-e.at);}
      timer=setInterval(schedule,90);schedule();
    }
    function schedule(){
      if(!playing||!ctx||!bus)return;
      const pos=currentPosition();if(pos>=DURATION){switchTrack(1);return;}
      while(cursor<score.events.length&&score.events[cursor].at<=pos+.32){const e=score.events[cursor++];const target=epoch+e.at-elapsed, start=Math.max(ctx.currentTime+.012,target), offset=Math.max(0,start-target);if(offset<e.len-.012)voice(e,start,offset);}
      render();
    }
    function pause(reset=false){operation++;if(playing&&!reset)elapsed=currentPosition();playing=false;busy=false;stopTimer();disposeBus();killVoices();if(reset)elapsed=0;render();}
    async function start(){if(busy||playing)return;busy=true;const token=++operation;try{error.hidden=true;if(!ctx)createAudio();await ctx.resume();if(token!==operation)return;if(ctx.state!=='running')throw Error('Audio context not running');if(elapsed>=DURATION)elapsed=0;playing=true;prepareTransport();render();}catch(e){if(token===operation){playing=false;stopTimer();disposeBus();killVoices();error.textContent=ru()?'Не удалось запустить звук. Попробуйте снова.':'Audio could not start. Please try again.';error.hidden=false;render();}}finally{if(token===operation)busy=false;}}
    function seek(seconds){const wasPlaying=playing;elapsed=Math.max(0,Math.min(DURATION-.05,Number(seconds)||0));if(wasPlaying)prepareTransport();render();}
    function switchTrack(dir){const wasPlaying=playing||busy;pause(true);index=(index+dir+TRACKS.length)%TRACKS.length;score=makeScore(index);render();if(wasPlaying)start();}
    const seekControl=q('.xpf-progress');let seekFrame=null;
    // Native range control supports mouse, touch, drag and keyboard seeking.
    seekControl.addEventListener('input',()=>{const val=Number(seekControl.value);q('.xpf-time').textContent=fmt(val);seekControl.style.setProperty('--xpf-progress',`${100*val/DURATION}%`);if(seekFrame!==null)cancelAnimationFrame(seekFrame);seekFrame=requestAnimationFrame(()=>{seekFrame=null;seek(val);});});
    seekControl.addEventListener('change',()=>{if(seekFrame!==null){cancelAnimationFrame(seekFrame);seekFrame=null;seek(Number(seekControl.value));}});
    play.addEventListener('click',()=>playing||busy?pause():start());q('.xpf-prev').addEventListener('click',()=>switchTrack(-1));q('.xpf-next').addEventListener('click',()=>switchTrack(1));volume.addEventListener('input',()=>{if(master&&ctx)master.gain.setTargetAtTime((Number(volume.value)/100)**1.6*.85,ctx.currentTime,.06);});
    score=makeScore(index);
    new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});window.addEventListener('pagehide',()=>pause());render();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
