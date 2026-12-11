/* Independent, seeded pixel-art portrait generator. No gameplay RNG. */
'use strict';
const NpcPortrait = (() => {
  function generate(seed) {
    let state = seed >>> 0;
    const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
    const pick = a => a[Math.floor(next()*a.length)];
    const age = 20 + Math.floor(next()*56);
    const hair = age > 55 && next() < .75 ? '#aaa49a' : pick(['#352a25','#60412e','#987044','#79432d','#292729']);
    return {age, hair, width:pick([13,15,17]), jaw:pick([8,10,12]), eyes:pick([5,6,7]), nose:pick([2,3,4]), hairstyle:pick(['short','swept','long','receding','bald']), beard:pick(['none','stubble','short','long','moustache']), iris:pick(['#62766d','#62788b','#76563d']), coat:pick(['#46554a','#65503c','#4b5364','#655c3d','#593e3d']), scar:next()<.18, brows:pick([1,2]), mouth:pick([4,5,6])};
  }
  function render(canvas, seed) {
    const p=generate(seed), c=canvas.getContext('2d'); canvas.width=80; canvas.height=80; c.imageSmoothingEnabled=false;
    const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const poly=(points,color)=>{c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();};
    const w=p.width,j=p.jaw,L=40-w,R=40+w;

    if(p.hairstyle==='long') poly([[L-4,17],[R+4,17],[R+6,61],[L-6,61]],p.hair);
    poly([[9,80],[13,65],[29,59],[51,59],[67,65],[71,80]],p.coat);
    rect(33,51,14,14,'#a8795e'); rect(35,51,9,13,'#c79878');
    poly([[L,23],[L+4,13],[R-4,13],[R,23],[R,44],[40+j,55],[40,59],[40-j,55],[L,44]],'#815740');
    poly([[L+2,24],[L+5,16],[R-5,16],[R-2,24],[R-2,43],[40+j-2,53],[40,56],[40-j+1,53],[L+2,43]],'#d2a080');
    poly([[L+3,24],[L+6,17],[40,16],[39,34],[34,43],[L+3,42]],'#e5b696');
    rect(L-3,33,4,10,'#b78364');rect(R-1,33,4,10,'#a8795e');
    for(const s of [-1,1]) {const x=40+s*p.eyes;rect(x-4,29,8,p.brows,p.hair);rect(x-4,34,8,3,'#f0d7bc');rect(x-1,34,3,3,p.iris);rect(x,34,1,2,'#242522');rect(x-4,37,8,1,'#a8795e');}
    rect(39,35,2,8,'#e5b696');rect(40-p.nose,43,p.nose*2,2,'#a8795e');rect(40-p.mouth,49,p.mouth*2,1,'#784b40');rect(38,51,4,1,'#e5b696');
    if(p.age>48){rect(34,22,12,1,'#b9896e');rect(32,25,16,1,'#b9896e');rect(L+3,39,4,1,'#a8795e');rect(R-7,39,4,1,'#a8795e');}
    if(p.hairstyle==='short'||p.hairstyle==='long') poly([[L-1,32],[L-2,19],[L+4,11],[R-4,11],[R+2,19],[R+1,32],[R-3,23],[L+3,23]],p.hair);
    if(p.hairstyle==='swept') poly([[L-1,31],[L-2,18],[L+8,9],[R-2,12],[R+2,20],[R,31],[R-5,20],[L+4,26]],p.hair);
    if(p.hairstyle==='receding'){rect(L-1,22,4,12,p.hair);rect(R-3,22,4,12,p.hair);}
    if(p.beard==='short'||p.beard==='long'){poly([[L+1,40],[L+5,48],[34,46],[40,48],[46,46],[R-5,48],[R-1,40],[40+j,56],[40,p.beard==='long'?69:60],[40-j,56]],p.hair);rect(36,49,8,1,'#b78364');}
    if(p.beard==='moustache'){rect(33,46,14,3,p.hair);rect(32,48,3,2,p.hair);rect(45,48,3,2,p.hair);}
    if(p.beard==='stubble') for(let y=47;y<56;y+=2) for(let x=40-j+2;x<40+j-1;x+=3) if((x+y)%4!==0) rect(x,y,1,1,'#96715d');
    if(p.scar){rect(R-7,38,1,4,'#87574c');rect(R-8,42,1,3,'#87574c');}
    poly([[23,62],[36,73],[31,80],[20,65]],'#8b7959');poly([[57,62],[44,73],[49,80],[60,65]],'#8b7959');rect(39,74,3,3,'#bba16b');
    return p;
  }
  return {generate,render};
})();
if(typeof module!=='undefined') module.exports=NpcPortrait;
