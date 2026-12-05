import {test,expect} from '@playwright/test';
import {writeFileSync} from 'node:fs';

test('the laser is held by its grip, stowed on the jetpack during sprinting and safely drawn afterwards',async({page})=>{
  test.setTimeout(150000);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:1000,height:800});
  await page.addInitScript(()=>{
    let lock=null;Object.defineProperty(document,'pointerLockElement',{get:()=>lock});
    HTMLCanvasElement.prototype.requestPointerLock=async function(){lock=this;document.dispatchEvent(new Event('pointerlockchange'));};
    document.exitPointerLock=()=>{lock=null;document.dispatchEvent(new Event('pointerlockchange'));};
  });
  await page.route('**/src/main.js*',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:await response.text()+`
      renderer.setPixelRatio(0.6);renderer.shadowMap.enabled=false;
      window.laserCarryTest={
        set(sprint,firstPerson=false){
          screenshotMode=true;state.firstPerson=firstPerson;state.sprinting=sprint;
          state.depthVelocity=sprint?1:0;state.steerVelocity=0;state.flightHeight=state.jetpackBurn=0;
          state.laserActive=sprint;state.weaponMode='shots';
          for(let i=0;i<60;i++){updateRunAnimation(1/60,sprint?1:0,1,sprint?1:0);updateLaser(1/60);}
          ship.updateMatrixWorld(true);
        },
        read(){
          const expected=handLaser.parent.localToWorld(laserGripPosition.clone());
          return {mount:handLaser.group.parent.name,stowed:handLaser.stowed,canFire:handLaser.canFire,
            gripError:handLaser.grip.getWorldPosition(new THREE.Vector3()).distanceTo(expected),
            fingers:limbRig.find(rig=>rig.glove===handLaser.parent).handGrip,
            beam:handLaser.beam.visible,flash:handLaser.muzzleFlash.visible,shots:laserShots.filter(shot=>shot.visible).length,
            relativePosition:handLaser.group.position.toArray()};
        },
        capture(back=false){
          state.firstPerson=false;ship.visible=true;
          const playerPosition=ship.position.clone();ship.position.x+=12;ship.position.z+=15;
          ship.position.y=terrainHeight(ship.position.x,ship.position.z)+1;
          dayStartedAt=performance.now()-210000;pausedAt=null;updateSunAndKeyLight();
          const position=camera.position.clone(),rotation=camera.quaternion.clone();
          camera.position.copy(ship.position).add(new THREE.Vector3(-1.8,0.8,back?-2.4:2.4).applyAxisAngle(new THREE.Vector3(0,1,0),state.faceYaw));
          camera.lookAt(ship.position.clone().add(new THREE.Vector3(-0.15,0.2,-0.1)));
          skyDome.position.copy(camera.position);renderer.render(scene,camera);const data=canvas.toDataURL();
          camera.position.copy(position);camera.quaternion.copy(rotation);ship.position.copy(playerPosition);return data;
        },
      };
    `});
  });
  const read=()=>page.evaluate(()=>window.laserCarryTest.read());
  await page.goto('http://127.0.0.1:5173/');await page.locator('#start-button').click();
  await page.evaluate(()=>window.laserCarryTest.set(false));
  const held=await read();expect(held).toMatchObject({mount:'astronaut-hand-right',stowed:false,canFire:true});
  expect(held.gripError).toBeLessThan(0.001);expect(held.fingers).toBeGreaterThan(0.8);
  if(process.env.ROSPACE_CAPTURE){const data=await page.evaluate(()=>window.laserCarryTest.capture());writeFileSync('/tmp/rospace-laser-grip.png',Buffer.from(data.split(',')[1],'base64'));}
  for(const firstPerson of [false,true]) {
    await page.evaluate(firstPerson=>window.laserCarryTest.set(true,firstPerson),firstPerson);
    expect(await read()).toMatchObject({mount:'jetpack-laser-holster',stowed:true,canFire:false,beam:false,flash:false,shots:0,relativePosition:[0,0,0]});
    if(!firstPerson&&process.env.ROSPACE_CAPTURE){const data=await page.evaluate(()=>window.laserCarryTest.capture(true));writeFileSync('/tmp/rospace-laser-holster.png',Buffer.from(data.split(',')[1],'base64'));}
    await page.evaluate(()=>window.laserCarryTest.set(false));
    const drawn=await read();expect(drawn).toMatchObject({mount:'astronaut-hand-right',stowed:false,canFire:true});
    expect(drawn.gripError).toBeLessThan(0.001);expect(drawn.relativePosition).toEqual(held.relativePosition);
  }
  expect(errors).toEqual([]);
});
