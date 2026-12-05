import { test,expect } from '@playwright/test';

test('near and distant objects hide the sun, with partial occlusion and a curved planet horizon',async({page})=>{
  test.setTimeout(150000);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.setViewportSize({width:800,height:600});
  await page.route('**/src/main.js*',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:await response.text()+`
      renderer.setPixelRatio(1);renderer.shadowMap.enabled=false;
      window.sunOcclusionTest=(distance,partial=false,transparent=false,planet=false)=>{
        screenshotMode=true;
        for(const object of scene.children)object.visible=object===skyDome||object===sun||object===camera;
        sun.visible=true;sun.material.opacity=1;sun.material.color.set(0xffffff);
        camera.position.set(0,planet?2:100,0);camera.far=6000;camera.updateProjectionMatrix();
        sunDirection.set(0,planet?0:0.1,-1).normalize();
        camera.lookAt(camera.position.clone().add(sunDirection));camera.updateMatrixWorld(true);
        sun.position.copy(camera.position).addScaledVector(sunDirection,sunDistance);skyDome.position.copy(camera.position);
        const panel=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshBasicMaterial({color:0x000000,fog:false,toneMapped:false,transparent,opacity:1}));
        panel.position.copy(camera.position).addScaledVector(sunDirection,distance);
        panel.quaternion.copy(camera.quaternion);if(partial)panel.position.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0),-100);
        panel.renderOrder=transparent?-1:0;panel.visible=!planet;scene.add(panel);
        const gl=renderer.getContext();
        const pixel=(x,y)=>{const value=new Uint8Array(4);gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,value);return Array.from(value).slice(0,3);};
        renderer.render(scene,camera);
        const on={center:pixel(400,300),left:pixel(396,300),right:pixel(404,300),above:pixel(400,304),below:pixel(400,293)};
        sun.visible=false;renderer.render(scene,camera);
        const off={center:pixel(400,300),left:pixel(396,300),right:pixel(404,300),above:pixel(400,304),below:pixel(400,293)};
        panel.removeFromParent();panel.geometry.dispose();panel.material.dispose();sun.visible=true;
        return {on,off};
      };
    `});
  });
  await page.goto('http://127.0.0.1:5173/');await page.locator('#start-button').click();
  const difference=(a,b)=>a.reduce((sum,value,index)=>sum+Math.abs(value-b[index]),0);
  for(const distance of [100,1200,4000])for(const transparent of [false,true]) {
    const result=await page.evaluate(args=>window.sunOcclusionTest(...args),[distance,false,transparent,false]);
    expect(difference(result.on.center,result.off.center)).toBeLessThan(3);
  }
  const partial=await page.evaluate(()=>window.sunOcclusionTest(1200,true));
  expect(difference(partial.on.left,partial.off.left)).toBeLessThan(3);
  expect(difference(partial.on.right,partial.off.right)).toBeGreaterThan(50);
  const planet=await page.evaluate(()=>window.sunOcclusionTest(1200,false,false,true));
  expect(difference(planet.on.above,planet.off.above)).toBeGreaterThan(30);
  expect(difference(planet.on.below,planet.off.below)).toBeLessThan(5);
  expect(errors).toEqual([]);
});
