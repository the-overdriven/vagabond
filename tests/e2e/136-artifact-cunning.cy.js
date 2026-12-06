describe('Cunning artifact targeting', () => {
  for (const width of [1440,390]) it(`opens the Whirling Razor lane picker and commits only a legal lane at ${width}px`, () => {
    cy.viewport(width,width===390?844:900)
    cy.visit('/')
    cy.get('#loadingOverlay',{timeout:60000}).should('not.be.visible')
    cy.readFile('tests/saves/Tester_start.json').then(save => {
      cy.window().then(win => {
        win.cunningFixture=save
        win.eval(`(() => {
          loadGameFromObject(window.cunningFixture,{isReplayInit:true})
          replayAnimationsDisabled=true
          currentZ=0;currentCave=-1;map=surfaceMap;spawnPoint={x:110,y:110}
          player.x=40;player.y=40
          enemies=[];npcs=[];groundItems=[];occupied=new Set()
          for(let y=33;y<=47;y++)for(let x=33;x<=47;x++){
            map[y][x]='grass';grasslandTrees.delete(keyXY(x,y));discovered[y][x]=true
          }
          player.inventory=[makeArtifactTrinket('Mask',ARTIFACT_EFFECTS[0],0,'whirling_razor')]
          snapCameraToPlayer()
          toggleInv(true)
        })()`)
      })
    })
    cy.get('#invList .artifact-domain-power.domain-cunning').should('contain.text','Whirling Razor')
      .and('have.css','color','rgb(255, 82, 102)')
    cy.contains('#invList .invitem','Whirling Razor').contains('button',/^Use$/).click()
    cy.window().then(win=>win.eval(`(async () => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)}
      const before=turnCount
      check(fireballAim?.cunning==='whirling_razor','the inventory Use button opens lane targeting')
      map[40][42]='mountain'
      setFireballTarget(44,40)
      check(document.getElementById('fireballCast').disabled,'a wall invalidates the preview')
      check(!await castAimedFireball()&&turnCount===before,'an obstructed lane consumes no action')
      map[40][42]='grass'
      setFireballTarget(44,40)
      check(!document.getElementById('fireballCast').disabled,'the clear lane is available')
      check(await castAimedFireball(),'the chosen lane activates')
      check(!fireballAim&&player.cunning.razor.index===1&&turnCount===before+1,
        'the blade starts progressing in the same committed turn')
    })()`))
    cy.window().should(win => {
      expect(win.eval(`['cunningSpringplate','cunningBacktrail'].every(key=>{
        const image=preloadedImages.get(RENDER_STYLE.specialTiles[key].image)
        return image?.naturalWidth===100&&image.naturalHeight===100
      })`)).to.equal(true)
    })
    cy.get('#whirlingRazorSprite').should('be.visible').and($sprite=>{
      const sprite=$sprite[0],win=sprite.ownerDocument.defaultView
      expect([sprite.naturalWidth,sprite.naturalHeight]).to.deep.equal([100,100])
      if (!win.matchMedia('(prefers-reduced-motion: reduce)').matches)
        expect(win.getComputedStyle(sprite).animationName).to.equal('whirling-razor-spin')
    })
    cy.window().then(win=>win.eval('USE_TILE_IMAGES=false;render()'))
    cy.get('#whirlingRazorView').should('not.be.visible')
  })
})
