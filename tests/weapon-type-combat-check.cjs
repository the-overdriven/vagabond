const assert = require('node:assert/strict')
const {run, context} = require('./helpers/node-game-runtime.cjs')

async function main() {
  await run('loadContent()')
  context.fixture = require('./saves/Tester_start.json')
  run(`loadGameFromObject(fixture,{isReplayInit:true});
    log=()=>{};showDesktopCombatTooltip=()=>{};updateMobileInfoPanel=()=>{};
    enemyIsVisibleOnMainView=()=>false;currentZ=0;map=surfaceMap;
    enemies=[];occupied=new Set();npcs=[];turnCount=100;player.x=40;player.y=40;
    window.makeVictim=(name,id,x=41)=>addEnemy({...ENEMY_TEMPLATE_BY_NAME[name],
      id,baseName:name,x,y:40,hp:125,maxHp:125,level:0,alive:true,equipment:null});
    window.wolf=makeVictim('Wolf','wolf'),window.goblin=makeVictim('Goblin','goblin',42),
      window.skeleton=makeVictim('Skeleton','skeleton',43),window.gargoyle=makeVictim('Gargoyle','gargoyle',44),
      window.bat=makeVictim('Giant Bat','bat',45);
    window.originalChance=chance;window.originalRng=rng;chance=()=>true;`)
  assert(run(`weaponTypeDamageMultiplier('blunt',skeleton)===1.15 &&
    weaponTypeDamageMultiplier('blunt',gargoyle)===1.15 &&
    weaponTypeDamageMultiplier('blunt',wolf)===1 &&
    weaponTypeDamageMultiplier('slashing',wolf)===1.15 &&
    weaponTypeDamageMultiplier('slashing',goblin)===1 &&
    weaponTypeDamageMultiplier('slashing',skeleton)===1`))
  run(`player.equip.weapon={kind:'weapon',base:'Club',name:'Club',atk:4,grace:2}`)
  assert(run('playerBreachAtk()===playerAtk()*1.25'))
  run(`player.equip.weapon={kind:'weapon',base:'Dagger',name:'Dagger',atk:4,grace:2}`)
  assert(run('playerBreachAtk()===playerAtk()'))
  assert(run(`weaponTypeHitBonus('piercing',bat)===.1 &&
    weaponTypeDodgeMultiplier('piercing',bat)===2/3 &&
    weaponTypeHitBonus('slashing',bat)===0 &&
    weaponTypeHitBonus('piercing',wolf)===0`))
  run(`bat.groundingLostAbilities=['fly']`)
  assert(run("weaponTypeHitBonus('piercing',bat)===0"))
  assert(run("weaponTypeDefense('piercing',20)===15 && weaponTypeDefense('blunt',20)===20"))
  run('chance=()=>false')
  assert(run("weaponTypeDefense('piercing',20)===20"))
  run('chance=()=>true')
  run(`applyWeaponTypeHitStatus(wolf,'blunt',3,true);
    applyWeaponTypeHitStatus(wolf,'slashing',0,false);
    applyWeaponTypeHitStatus(skeleton,'slashing',3,false);
    applyWeaponTypeHitStatus(gargoyle,'slashing',3,false)`)
  assert(run('!wolf.weaponStunActions&&!wolf.bleedDamageRemaining&&!skeleton.bleedDamageRemaining&&!gargoyle.bleedDamageRemaining'))
  run(`applyWeaponTypeHitStatus(wolf,'blunt',3,false);
    applyWeaponTypeHitStatus(wolf,'blunt',3,false);
    applyWeaponTypeHitStatus(goblin,'slashing',3,false);
    applyPlayerVenomToEnemy(goblin)`)
  assert(run('wolf.weaponStunActions===1&&goblin.bleedDamageRemaining===25&&goblin.poisonDamageRemaining===25'))
  run('turnCount++;tickEnemyBleeding();tickEnemyPoison()')
  assert(run('goblin.hp===125'))
  run('turnCount++;tickEnemyBleeding();tickEnemyPoison()')
  assert(run('goblin.hp===121&&goblin.bleedDamageRemaining===23&&goblin.poisonDamageRemaining===23'))
  context.saved=run('JSON.parse(JSON.stringify(buildSaveObject()))')
  run(`loadGameFromObject(saved,{isReplayInit:true});window.wolf=enemies.find(e=>e.id==='wolf');
    window.goblin=enemies.find(e=>e.id==='goblin')`)
  assert(run('wolf.weaponStunActions===1&&goblin.bleedDamageRemaining===23&&goblin.bleedDamagePerTurn===2'))
  assert(run('skipWeaponStunAction(wolf)&&!skipWeaponStunAction(wolf)'))
  run('currentZ=-1;turnCount+=5;tickEnemyBleeding()')
  assert(run('goblin.bleedDamageRemaining===23'))
  run('currentZ=0;map=surfaceMap;chance=()=>true;applyWeaponTypeHitStatus(goblin,"slashing",3,false)')
  assert(run('goblin.bleedDamageRemaining===25&&goblin.poisonDamageRemaining===23'))
  run('for(let i=0;i<13;i++){turnCount++;tickEnemyBleeding()}')
  assert(run('goblin.bleedDamageRemaining===1'))
  run('turnCount++;tickEnemyBleeding()')
  assert(run('goblin.bleedDamageRemaining===0&&goblin.hp===96'))
  run('goblin.hp=1;applyWeaponTypeHitStatus(goblin,"slashing",3,false);turnCount+=2;tickEnemyBleeding()')
  assert(run('!goblin.alive'))
  run('rng=()=>0')
  assert(run('damageRoll(10,0)===6&&damageRoll(100,10)===28'))
  run('rng=()=>.999999')
  assert(run('damageRoll(10,0)===13&&damageRoll(100,10)===67'))
  run('rng=originalRng;chance=originalChance')
  await run(`(async()=>{
    player.hp=playerMaxHp();player.equip={weapon:null,armor:null,shield:null};player.godMode=false;
    enemies=[];occupied=new Set();map=surfaceMap;currentZ=0;player.x=40;player.y=40;
    const target=makeVictim('Skeleton','actual-blunt');target.hp=125;target.aware=true;
    const oldDamage=damageRoll,oldChance=chance;
    let seenAtk=0,seenDef=0;
    damageRoll=(atk,def)=>{seenAtk=atk;seenDef=def;return 3};
    try {
      player.equip.weapon={kind:'weapon',base:'Club',name:'Club',atk:4,grace:2};
      chance=p=>p===.05;
      const base=playerAtk()*artifactMeleeDamageMultiplier(target);
      if(!await playerAttackEnemy(target,null,{single:true})||Math.abs(seenAtk-base*1.15)>1e-8||
          target.weaponStunActions!==1)throw Error('real blunt hit must use affinity and stun');
      const beast=makeVictim('Wolf','actual-slash');
      player.equip.weapon={kind:'weapon',base:'Short Sword',name:'Short Sword',atk:4,grace:2};
      const slashBase=playerAtk()*artifactMeleeDamageMultiplier(beast);
      if(!await playerAttackEnemy(beast,null,{single:true})||
          Math.abs(seenAtk-slashBase*1.15)>1e-8||beast.bleedDamageRemaining!==25)
        throw Error('real slash hit must use affinity and bleeding');
      const armored=makeVictim('Gargoyle','actual-pierce');
      player.equip.weapon={kind:'weapon',base:'Dagger',name:'Dagger',atk:4,grace:2};
      chance=p=>p===.20;
      const def=twoHandedDefence(ArtifactCraftwork.targetDefense(player.equip.weapon,enemyDef(armored)));
      if(!await playerAttackEnemy(armored,null,{single:true})||seenDef!==def*.75)
        throw Error('real piercing hit must ignore part of effective DEF');
      const bow=makeShortBowItem();player.equip.weapon=bow;
      const arrowDef=ArtifactCraftwork.targetDefense(bow,enemyDef(armored));
      resolvePlayerBowShot(armored,bow,{primary:false,venomArrow:false,focusedPair:true,impactAt:0});
      if(seenDef!==arrowDef*.75)throw Error('arrow must use piercing defense rule');
    } finally {damageRoll=oldDamage;chance=oldChance}
  })()`)
  console.log('PASS weapon affinities, stun, bleed, poison, save/load, floor pause, and wider damage')
}

main().catch(error=>{console.error(error.stack);process.exitCode=1})
