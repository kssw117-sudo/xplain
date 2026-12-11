/* XPlain Frequencies — original procedural ambient, no API or audio downloads. */
(() => {
  'use strict';
  const ENABLE_DEVELOPMENT_TAPE = true; // Set false after release.
  const script = document.currentScript;
  const base = script?.src || document.baseURI;
  const css = document.createElement('link'); css.rel='stylesheet'; css.href=new URL('./frequencies.css?v=0210',base).href;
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
    player.innerHTML=`<div class="xpf-top"><strong>◉ XPLAIN / FREQUENCIES</strong><span class="xpf-status">STANDBY</span></div><div class="xpf-controls"><button type="button" class="xpf-prev" aria-label="Previous track">${svg('prev')}</button><button type="button" class="xpf-play" aria-label="Play">${svg('play')}</button><button type="button" class="xpf-next" aria-label="Next track">${svg('next')}</button><div class="xpf-track"><span class="xpf-title"></span><span class="xpf-index"></span></div><div class="xpf-wave" aria-hidden="true">${Array.from({length:23},(_,i)=>`<i style="--h:${5+Math.round(24*Math.abs(Math.sin(i*1.71)*Math.cos(i*.31)))}px;--d:${-i*.073}s"></i>`).join('')}</div></div><div class="xpf-bottom"><span class="xpf-time">00:00</span><div class="xpf-progress" role="progressbar" aria-label="Track progress" aria-valuemin="0" aria-valuemax="144" aria-valuenow="0"><i></i></div><span>${fmt(DURATION)}</span><label class="xpf-volume">${svg('volume')}<input type="range" min="0" max="100" value="42" aria-label="Volume"></label></div><div class="xpf-error" role="status" hidden></div>`;
    (hero.querySelector('.principles')||hero.lastElementChild)?.after(player);
    let tape=null;
    if(ticker&&ENABLE_DEVELOPMENT_TAPE){tape=document.createElement('div');tape.className='xpf-tape';tape.setAttribute('aria-label','Product in development');const group='<div class="xpf-tape-group"><span class="xpf-stripes"></span><span>PRODUCT IN DEVELOPMENT</span><b>✳</b><span>DO NOT CROSS</span><b>✳</b><span>INVESTIGATION IN PROGRESS</span><span class="xpf-stripes"></span><span>PRODUCT IN DEVELOPMENT</span><b>✳</b><span>DO NOT CROSS</span><b>✳</b><span>INVESTIGATION IN PROGRESS</span></div>';tape.innerHTML=`<div class="xpf-tape-track" aria-hidden="true">${group}${group}</div><button type="button" class="xpf-tape-toggle" aria-label="Pause warning tape" aria-pressed="false">Ⅱ</button>`;ticker.after(tape);tape.querySelector('button').addEventListener('click',e=>{const paused=tape.dataset.paused!=='true';tape.dataset.paused=String(paused);e.currentTarget.textContent=paused?'▶':'Ⅱ';e.currentTarget.setAttribute('aria-pressed',String(paused));e.currentTarget.setAttribute('aria-label',paused?'Resume warning tape':'Pause warning tape');});}
    const q=s=>player.querySelector(s), play=q('.xpf-play'), volume=q('input'), error=q('.xpf-error');
    let index=0, ctx=null, master=null, dry=null, wet=null, filter=null, playing=false, busy=false, elapsed=0, epoch=0, nextNote=0, step=0, timer=null, voices=new Set(), operation=0;
    const ru=()=>document.documentElement.lang.toLowerCase().startsWith('ru');
    function render(){q('.xpf-title').textContent=TRACKS[index].title;q('.xpf-index').textContent=`${String(index+1).padStart(2,'0')} / ${String(TRACKS.length).padStart(2,'0')} · ${ru()?'АМБИЕНТ':'AMBIENT'}`;q('.xpf-status').textContent=playing?(ru()?'В ЭФИРЕ':'ON AIR'):(ru()?'ОЖИДАНИЕ':'STANDBY');player.dataset.playing=String(playing);play.innerHTML=svg(playing?'pause':'play');play.setAttribute('aria-label',playing?(ru()?'Пауза':'Pause'):(ru()?'Воспроизвести':'Play'));q('.xpf-prev').setAttribute('aria-label',ru()?'Предыдущий трек':'Previous track');q('.xpf-next').setAttribute('aria-label',ru()?'Следующий трек':'Next track');volume.setAttribute('aria-label',ru()?'Громкость':'Volume');const t=Math.min(DURATION,playing&&ctx?elapsed+Math.max(0,ctx.currentTime-epoch):elapsed);q('.xpf-time').textContent=fmt(t);q('.xpf-progress i').style.width=`${100*t/DURATION}%`;q('.xpf-progress').setAttribute('aria-valuenow',String(Math.floor(t)));}
    function createAudio(){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Web Audio unavailable');ctx=new AC();master=ctx.createGain();master.gain.value=(Number(volume.value)/100)**1.6*.65;const comp=ctx.createDynamicsCompressor();comp.threshold.value=-19;comp.ratio.value=4;master.connect(comp).connect(ctx.destination);filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=1250;filter.Q.value=.4;dry=ctx.createGain();dry.gain.value=.78;wet=ctx.createGain();wet.gain.value=.27;const conv=ctx.createConvolver();const len=Math.floor(ctx.sampleRate*3.6), ir=ctx.createBuffer(2,len,ctx.sampleRate);for(let ch=0;ch<2;ch++){const a=ir.getChannelData(ch);for(let i=0;i<len;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.1)*.65;}conv.buffer=ir;filter.connect(dry).connect(master);filter.connect(conv).connect(wet).connect(master);}
    const hz=m=>440*2**((m-69)/12);
    function voice(midi,time,length,amp,type='sine',pan=0,detune=0){const osc=ctx.createOscillator(),g=ctx.createGain();osc.type=type;osc.frequency.value=hz(midi);osc.detune.value=detune;g.gain.setValueAtTime(.00001,time);g.gain.exponentialRampToValueAtTime(Math.max(.00002,amp),time+Math.min(length*.35,1.8));g.gain.exponentialRampToValueAtTime(.00001,time+length);osc.connect(g);let p=null;if(ctx.createStereoPanner){p=ctx.createStereoPanner();p.pan.value=pan;g.connect(p).connect(filter);}else g.connect(filter);const v={osc,g,p};voices.add(v);osc.onended=()=>{voices.delete(v);try{osc.disconnect();g.disconnect();p?.disconnect();}catch{}};osc.start(time);osc.stop(time+length+.02);}
    function killVoices(){if(!ctx)return;for(const v of voices){try{v.osc.onended=null;v.osc.stop();v.osc.disconnect();v.g.disconnect();v.p?.disconnect();}catch{}}voices.clear();}
    function schedule(){if(!playing||!ctx)return;const t=TRACKS[index];while(nextNote<ctx.currentTime+.35){const at=Math.max(ctx.currentTime+.025,nextNote), n=step++, bar=Math.floor(n/8), shifts=[0,0,-2,3,0,5,-2,0], root=t.root+shifts[bar%shifts.length];if(n%8===0){t.mode.forEach((interval,j)=>voice(root+interval+(j?12:0),at,t.tempo*8.9,.035/(1+j*.20),'sine',(j-1.5)*.28));voice(root-12,at,t.tempo*8.5,.032,'sine',0);voice(root+12,at,t.tempo*8.2,.009,'triangle',-.24,-5);voice(root+12,at,t.tempo*8.2,.009,'triangle',.24,5);}if(n%3!==2){const m=root+24+t.melody[(n+bar)%t.melody.length];voice(m,at,t.tempo*2.3,.027,'sine',n%2?.32:-.32);if(n%4===0)voice(m+12,at+.18,t.tempo*1.5,.007,'triangle',n%2?-.4:.4);}if(n%4===2)voice(root+7,at,t.tempo*3.1,.019,'triangle',.1);nextNote+=t.tempo;}if(elapsed+ctx.currentTime-epoch>=DURATION){switchTrack(1);return;}render();}
    function stopTimer(){if(timer!==null){clearInterval(timer);timer=null;}}
    function pause(reset=false){operation++;if(playing&&ctx&&!reset)elapsed=Math.min(DURATION,elapsed+Math.max(0,ctx.currentTime-epoch));playing=false;busy=false;stopTimer();killVoices();if(reset)elapsed=0;render();if(ctx&&ctx.state==='running')ctx.suspend().catch(()=>{});}
    async function start(){if(busy||playing)return;busy=true;const token=++operation;try{error.hidden=true;if(!ctx)createAudio();await ctx.resume();if(token!==operation)return;if(ctx.state!=='running')throw Error('Audio context not running');if(elapsed>=DURATION)elapsed=0;playing=true;epoch=ctx.currentTime;nextNote=epoch+.07;step=Math.floor(elapsed/TRACKS[index].tempo);timer=setInterval(schedule,100);schedule();render();}catch(e){if(token===operation){playing=false;stopTimer();killVoices();error.textContent=ru()?'Не удалось запустить звук. Попробуйте снова.':'Audio could not start. Please try again.';error.hidden=false;render();}}finally{if(token===operation)busy=false;}}
    function switchTrack(dir){const wasPlaying=playing||busy;pause(true);index=(index+dir+TRACKS.length)%TRACKS.length;render();if(wasPlaying)start();}
    play.addEventListener('click',()=>playing||busy?pause():start());q('.xpf-prev').addEventListener('click',()=>switchTrack(-1));q('.xpf-next').addEventListener('click',()=>switchTrack(1));volume.addEventListener('input',()=>{if(master&&ctx)master.gain.setTargetAtTime((Number(volume.value)/100)**1.6*.65,ctx.currentTime,.06);});
    new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});window.addEventListener('pagehide',()=>pause());render();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
