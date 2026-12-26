function beginNewGame(name = 'Wand Tester') {
  cy.visit('/')
  cy.get('#raceOverlay .panelbox').should('be.visible')
  cy.get('#raceName').clear().type(name)
  cy.get('#worldSizeSelect').select('XS')
  cy.get('#btnBegin').click()
  cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
  cy.get('#raceOverlay').should('not.have.class', 'show')
  cy.window().should(win => expect(win.eval('worldGenerating')).to.equal(false))
}

function prepareFlatField() {
  return `
    enemies=[];groundItems=[];npcs=[];occupied=new Set()
    currentZ=0;currentCave=-1;map=surfaceMap
    for(let y=30;y<=50;y++)for(let x=30;x<=50;x++){
      map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));discovered[y][x]=true
    }
    player.x=40;player.y=40;player.hp=200;player.maxHp=200
    player.inventory=[];player.berserkTurns=0;player.godMode=false
    deathTransition=null;attackAnim=null;cameraAnimating=false
    player.omens=ArtifactOmens.freshState();player.wayfaring=ArtifactWayfaring.freshState()
  `
}

describe('Wands', () => {
  it('generates loose, chest and merchant wands and reveals one by using it unidentified', () => {
    cy.viewport(1440, 900)
    beginNewGame('Wand Tester')
    cy.window().then(win => {
      const result = win.eval(`(() => {
        const loose=groundItems.filter(item=>(item.level??0)===0 && Wands.isKind(item.kind))
        const stock=merchantStock.filter(item=>Wands.isKind(item.kind))
        const marked=groundItems.filter(item=>item.wandKind)
        return {
          loose:loose.length,looseKinds:loose.map(item=>item.kind),
          stock:stock.length,stockIdentified:stock[0]?.identified,
          stockUses:stock[0]?.uses,stockMaxUses:stock[0]?.maxUses,
          markedValid:marked.every(item=>Wands.isKind(item.wandKind))
        }
      })()`)
      expect(result.loose, 'three loose wands on the surface').to.equal(3)
      expect(result.looseKinds.every(kind => win.eval(`Wands.isKind(${JSON.stringify(kind)})`))).to.equal(true)
      expect(result.stock, 'one guaranteed merchant wand').to.equal(1)
      expect(result.stockIdentified).to.equal(false)
      expect(result.stockUses).to.be.within(5, 10)
      expect(result.stockUses).to.equal(result.stockMaxUses)
      expect(result.markedValid, 'generated chest wand marks are valid kinds').to.equal(true)
    })
    cy.window().then(win => win.eval(`(() => {
      ${prepareFlatField()}
      for(let i=0;i<200000;i++){
        player.characterId='ui-wands-'+i
        if(Wands.spellFor('amethystWand')==='borrowed_luck')break
      }
      addInventoryItem('amethystWand',{uses:2})
      invTab='all';toggleInv(true)
    })()`))
    cy.window().should(win => {
      expect(win.eval(`preloadedImages.has('img/icons/wand-amethyst.png')`)).to.equal(true)
    })
    cy.contains('#invList .invitem', 'Unidentified Amethyst Wand').should($row => {
      expect($row.text()).to.contain('Uses 2/2')
      expect($row.text()).not.to.contain('Borrowed Luck')
      const labels = [...$row[0].querySelectorAll('button')].map(button => button.textContent)
      expect(labels).to.deep.equal(['Use', 'Identify', 'Drop'])
      const image = $row[0].querySelector('.item-icon img')
      expect(image.naturalWidth, 'wand artwork loads').to.be.greaterThan(0)
    })
    cy.contains('#invList .invitem', 'Unidentified Amethyst Wand').find('button').contains('Use').click()
    cy.window().should(win => {
      const state = win.eval(`({
        identified:player.inventory[0]?.identified,uses:player.inventory[0]?.uses,
        maxUses:player.inventory[0]?.maxUses,luck:player.omens.borrowedLuck,
        invOpen
      })`)
      expect(state.identified).to.equal(true)
      expect(state.uses).to.equal(1)
      expect(state.maxUses).to.equal(2)
      expect(state.luck).to.be.greaterThan(0)
      expect(state.invOpen).to.equal(false)
    })
    cy.window().then(win => win.eval(`invTab='all';toggleInv(true)`))
    cy.contains('#invList .invitem', 'Amethyst Wand of Borrowed Luck').should($row => {
      expect($row.text()).to.contain('Uses 1/2')
      expect($row.text()).not.to.contain('Unidentified')
      const labels = [...$row[0].querySelectorAll('button')].map(button => button.textContent)
      expect(labels).to.deep.equal(['Use', 'Inspect', 'Drop'])
    })
    cy.contains('#invList .invitem', 'Amethyst Wand of Borrowed Luck').find('button').contains('Inspect').click()
    cy.window().should(win => {
      expect(win.eval('document.getElementById("logpanel").textContent')).to.contain('Borrowed Luck')
    })
    cy.viewport(390, 900)
    cy.window().then(win => win.eval('renderInventory()'))
    cy.contains('#invList .invitem', 'Amethyst Wand of Borrowed Luck').should($row => {
      const actions = [...$row[0].querySelectorAll('button')].map(button => button.getBoundingClientRect())
      const bound = $row[0].getBoundingClientRect()
      for (const rect of actions) {
        expect(rect.left).to.be.at.least(bound.left - 1)
        expect(rect.right).to.be.at.most(bound.right + 1)
        expect(rect.bottom).to.be.at.most(bound.bottom + 1)
      }
    })
  })

  it('sells a random unidentified wand at the village merchant and identifies it with a scroll', () => {
    cy.viewport(1440, 900)
    cy.visit('/')
    cy.get('#loadingOverlay', {timeout: 60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => {
      cy.window().then(win => {
        win.__wandSave = save
        try {
          win.eval(`loadGameFromObject(structuredClone(window.__wandSave),{isReplayInit:true});
            closeRaceSelect();replayPlaying=false;replayRecording=false;replaySimulationMode=false;
            replayAnimationsDisabled=true;`)
        } finally { delete win.__wandSave }
      })
    })
    cy.window().then(win => win.eval(`(() => {
      merchantStock=[];initializeMerchantWands()
      player.gold=1000;player.inventory=[];serviceNpc=null
      toggleTrade(true)
    })()`))
    let wandPrice
    cy.window().then(win => {
      const uses = win.eval('merchantStock.find(item=>Wands.isKind(item.kind)).uses')
      wandPrice = 300 + (uses - 5) * 50
    })
    cy.get('#tradeBuyList .invitem').filter(':contains("Unidentified")').should('have.length', 1)
    cy.get('#tradeBuyList .invitem').filter(':contains("Unidentified")').should($row => {
      expect($row.find('.nm').text()).to.contain('Wand | Uses ')
      expect($row.find('button').text()).to.equal('Buy for ' + wandPrice + 'g')
    })
    cy.get('#tradeBuyList .invitem').filter(':contains("Unidentified")').find('button').click()
    cy.window().should(win => {
      const state = win.eval(`({
        wands:player.inventory.filter(item=>Wands.isKind(item.kind)).length,
        stock:merchantStock.filter(item=>Wands.isKind(item.kind)).length,
        identified:player.inventory.find(item=>Wands.isKind(item.kind))?.identified,
        uses:player.inventory.find(item=>Wands.isKind(item.kind))?.uses,
        gold:player.gold
      })`)
      expect(state.wands).to.equal(1)
      expect(state.stock).to.equal(0)
      expect(state.identified).to.equal(false)
      expect(state.uses).to.be.within(5, 10)
      expect(state.gold).to.equal(1000 - wandPrice)
    })
    cy.window().then(win => win.eval(`(() => {
      window.boughtWand=player.inventory.find(item=>Wands.isKind(item.kind))
      window.boughtUses=boughtWand.uses
      addInventoryItem('idscroll')
      toggleTrade(false);invTab='all';toggleInv(true)
    })()`))
    cy.contains('#invList .invitem', 'Unidentified').find('button').contains('Identify').click()
    cy.window().should(win => {
      const state = win.eval(`({
        identified:boughtWand.identified,uses:boughtWand.uses,
        scrolls:player.inventory.filter(item=>item.kind==='idscroll').length,
        name:artifactDisplayName(boughtWand)
      })`)
      expect(state.identified).to.equal(true)
      expect(state.uses).to.equal(win.eval('boughtUses'))
      expect(state.scrolls).to.equal(0)
      expect(state.name).to.contain(' of ')
    })
    cy.window().then(win => win.eval('renderInventory()'))
    cy.contains('#invList .invitem', ' of ').find('button').contains('Inspect').should('be.visible')
  })
})
