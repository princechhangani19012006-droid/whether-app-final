// Same renderer for the optional dedicated worker and the local fallback.
function makeSurface(){
  return typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas')
}
// Find compact peaks in the original star field. Reject long streaks (a bright
// neighbour on the sampling ring), the central column and the horizon.
function skyPeaks(pixels){
 const W=2048,H=688,L=new Uint8Array(W*H)
 for(let i=0;i<L.length;i++){
   const j=i*4
   L[i]=(pixels[j]*3+pixels[j+1]*6+pixels[j+2])*.1
 }
 const ring=[-9,9,-9*W,9*W,6*W+6,-6*W+6,6*W-6,-6*W-6,4*W+8,-4*W+8,4*W-8,-4*W-8,8*W+4,-8*W+4,8*W-4,-8*W-4]
 const found=[]
 for(let y=13;y<H-13;y++)for(let x=13;x<W-13;x++){
   if((x>842&&x<1268)||(x>1270&&y>620))continue
   const i=y*W+x,v=L[i]
   if(v<90||v<L[i+1]||v<=L[i-1]||v<L[i+W]||v<=L[i-W]||
      v<L[i+W+1]||v<L[i-W-1]||v<L[i+W-1]||v<L[i-W+1])continue
   let sum=0,max=0
   for(const k of ring){const u=L[i+k];sum+=u;if(u>max)max=u}
   const base=sum/ring.length
   if(v-base>39&&v-max>18&&base<174)found.push({x,y,strength:v-base})
 }
 const peaks=[]
 for(const pt of found.sort((a,b)=>b.strength-a.strength)){
   if(peaks.every(l=>(pt.x-l.x)**2+(pt.y-l.y)**2>24**2))peaks.push(pt)
   if(peaks.length>=220)break
 }
 return peaks
}

// Reuse two exposures of each original point. Both preserve the outline,
// colour and position of the light. Unlit pixels stay transparent.
function preparePoints(image){
 const sample=makeSurface()
 sample.width=2048;sample.height=688
 const s=sample.getContext('2d',{willReadFrequently:true})
 s.drawImage(image,0,0)
 const pixels=s.getImageData(0,0,2048,688).data
 const points=skyPeaks(pixels)
 sample.width=sample.height=1
 const atlas=makeSurface(),size=24
 atlas.width=16*size;atlas.height=2*size*Math.max(1,Math.ceil(points.length/16))
 const c=atlas.getContext('2d'),tiles=c.createImageData(atlas.width,atlas.height)
 for(const [index,pt] of points.entries()){
   const {x,y}=pt
   pt.u=index%16*size;pt.v=Math.floor(index/16)*2*size
   pt.speed=1.25+(x*11+y*7)%211/100;pt.phase=(x*3+y*5)%61/10
   const floor=[0,0,0]
   for(let i=0;i<24;i++){
     const a=i*Math.PI/12,pos=((y+Math.round(10*Math.sin(a)))*2048+x+Math.round(10*Math.cos(a)))*4
     for(let ch=0;ch<3;ch++)floor[ch]+=pixels[pos+ch]/24
   }
   for(let v=0;v<size;v++)for(let u=0;u<size;u++){
     const dx=u-12,dy=v-12,d=Math.hypot(dx,dy)
     if(d>=11)continue
     const pos=((y+dy)*2048+x+dx)*4,j=((pt.v+v)*atlas.width+pt.u+u)*4,k=j+atlas.width*size*4
     const lift=Math.max(0,pixels[pos]-floor[0],pixels[pos+1]-floor[1],pixels[pos+2]-floor[2])
     const mask=Math.min(1,Math.max(0,(lift-3)/12))*Math.min(1,(11-d)/5)
     for(let ch=0;ch<3;ch++){
       const diff=Math.max(0,pixels[pos+ch]-floor[ch])
       tiles.data[j+ch]=pixels[pos+ch]+diff*2.9
       tiles.data[k+ch]=pixels[pos+ch]-diff*.87
     }
     tiles.data[j+3]=tiles.data[k+3]=255*mask
   }
 }
 c.putImageData(tiles,0,0)
 return (ctx,t)=>{
   for(const pt of points){
     const a=t*pt.speed+pt.phase
     const wave=.77*Math.sin(a)+.23*Math.cos(1.9*a+pt.phase)
     ctx.globalAlpha=wave>0?Math.pow(wave,1.7):-.91*wave
     ctx.drawImage(atlas,pt.u,pt.v+(wave<0?size:0),size,size,pt.x-12,pt.y-12,size,size)
   }
   ctx.globalAlpha=1
 }
}

// Source-only cloud layers. Each mask includes a margin of the neighbouring
// sky, so the cloud edge replaces its original position as it moves.
function prepareBanks(image){
 function bank(x,y,w,h,outline,soft,travel,rise,rate,phase){
   const tile=makeSurface()
   tile.width=w;tile.height=h
   const g=tile.getContext('2d')
   g.translate(-x,-y)
   const area=new Path2D(outline)
   g.lineJoin='round'
   for(let i=8;i>=1;i--){
     g.lineWidth=soft*i/4;g.globalAlpha=.085+.4*(1-i/8)
     g.stroke(area)
   }
   g.globalAlpha=1;g.fill(area)
   g.globalCompositeOperation='source-in'
   g.drawImage(image,0,0)
   return {tile,x,y,w,h,travel,rise,rate,phase}
 }
 const layers=[
   bank(0,637,426,200,'M-30 683 L238 681 L320 716 L358 770 L299 789 L135 811 L115 785 L80 769 L39 768 L-30 784 Z',19,15,2.7,.235,.2),
   bank(1672,488,376,370,'M1742 726 L1862 627 L2088 520 L2090 746 L1930 768 L1811 818 L1748 807 L1721 762 Z',22,25,4.1,.208,.6),
   bank(245,782,776,178,'M303 861 L487 878 L676 868 L817 818 L935 824 L967 893 L742 911 L487 910 L337 882 Z',19,12,2,.177,1.7),
   bank(1110,763,938,214,'M1169 881 L1266 846 L1382 828 L1480 853 L1576 872 L1721 860 L1855 814 L2090 792 L2090 916 L1623 930 L1180 917 Z',22,20,3.5,.192,2.1),
   bank(344,851,1704,146,'M405 909 L964 891 L1277 910 L1670 925 L2102 879 L2102 1036 L825 1040 L695 956 L456 924 Z',17,24,2,.163,1.3)
 ]
 return (ctx,t)=>{
   for(const {tile,x,y,w,h,travel,rise,rate,phase} of layers){
     const dx=travel*Math.sin(rate*t+phase),dy=rise*Math.sin(rate*t*1.42+phase)
     // Keep the outside edges pinned to the original frame.
     const left=x===0?0:dx,right=x+w===2048?0:dx,bottom=y+h===997?0:dy
     ctx.drawImage(tile,x+left,y+dy,w+right-left,h+bottom-dy)
   }
 }
}

// Sunday. Routes are measured in the original 2048 × 997 panorama.
// Colour stops stay attached to the artwork as the wave moves through them.
function createSkyRenderer(canvas,image){
 const ctx=canvas.getContext('2d')
 const ice='#31ddff',blue='#40baff',rose='#ff97b4',peach='#ffad79',gold='#ffce8c',lilac='#bcbdff'
 let routes,points,banks
 function prepare(){
   const paths=[],ends=[]
   function ray(width,colour,...pts){
     const path=new Path2D()
     path.moveTo(...pts[0])
     let length=0
     for(let i=0;i<pts.length-1;i++){
       const a=pts[i-1]||pts[i],b=pts[i],c=pts[i+1],d=pts[i+2]||c
       length+=Math.hypot(c[0]-b[0],c[1]-b[1])
       path.bezierCurveTo(b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,
         c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,c[0],c[1])
     }
     let tint=colour
     if(Array.isArray(colour)){
       const [axis,...stops]=colour
       tint=ctx.createLinearGradient(...axis)
       for(const [pos,hue] of stops)tint.addColorStop(pos,hue)
     }
     const i=paths.length
     for(const [x,y] of [pts[0],pts.at(-1)])if(x>0&&y>0&&x<2048)ends.push([x,y])
     paths.push({path,width,tint,offset:i*.381966,spacing:Math.min(635,Math.max(220,length*.83)),speed:210+i*41%104})
   }
   // Western arch and the cyan-to-coral return curve.
   ray(6,[[0,0,960,0],[0,ice],[.32,blue],[.46,rose],[.78,peach],[1,lilac]],
    [981,354],[949,264],[901,227],[829,199],[698,152],[552,126],[419,119],[319,128],[219,147],[99,173],[25,212],[-7,229])
   ray(6,[[0,203,0,480],[0,ice],[.38,ice],[.62,peach],[1,rose]],
    [830,202],[736,213],[651,239],[569,285],[503,335],[444,398],[397,477],[380,554],[384,630],[406,702],[449,762])
   ray(8,[[0,0,0,500],[0,lilac],[.34,rose],[.66,lilac],[1,peach]],
    [840,513],[880,440],[894,366],[885,276],[849,199],[793,122],[729,54],[664,-5])
   ray(3.1,rose,[946,394],[930,315],[895,246],[848,195],[777,124],[692,59],[581,-5])
   // The fan above the white centre.
   ray(7,ice,[1004,337],[1011,236],[1002,149],[981,66],[942,-5])
   ray(3,ice,[992,131],[994,85],[997,31],[999,8],[1010,5])
   ray(3.2,blue,[977,305],[955,210],[927,138],[887,59],[863,-4])
   ray(2.6,ice,[971,295],[946,228],[905,174],[878,146],[812,61])
   ray(3,ice,[1022,276],[1025,189],[1031,104],[1037,38],[1041,-5])
   ray(11,rose,[1046,338],[1043,235],[1055,150],[1077,65],[1096,-6])
   ray(5.5,[[0,0,0,400],[0,rose],[.6,lilac],[1,ice]],[1084,391],[1067,310],[1068,230],[1081,134],[1115,-6])
   // Sweeps down to the western horizon and central valley.
   ray(8,[[0,364,0,852],[0,rose],[.48,gold],[1,peach]],
    [942,343],[928,404],[875,480],[795,563],[684,655],[560,735],[438,789],[303,829],[199,847],[84,854])
   ray(10,[[0,344,0,800],[0,ice],[.43,lilac],[.72,rose],[1,peach]],
    [1002,326],[977,408],[931,478],[861,551],[772,619],[669,682],[566,733],[475,773])
   ray(5.6,peach,[984,398],[915,508],[838,609],[743,702],[642,776],[552,824],[469,858])
   ray(4.2,ice,[997,370],[973,465],[936,548],[859,656],[789,743],[698,823])
   ray(3.3,gold,[1018,375],[978,520],[945,602],[897,699],[851,764])
   ray(6,peach,[1041,305],[1049,452],[1048,555],[1039,677],[1027,786],[1018,856])
   ray(7,[[0,490,0,887],[0,gold],[.5,peach],[1,rose]],[1049,468],[1057,591],[1077,705],[1110,794],[1151,852],[1201,887])
   ray(3.2,gold,[1068,650],[1098,745],[1144,820],[1219,886])
   // Eastern junction and blue tips at the edge of the image.
   ray(9,[[0,0,0,515],[0,rose],[.47,peach],[1,gold]],
    [1247,490],[1220,389],[1236,303],[1270,228],[1326,143],[1394,64],[1470,-6])
   ray(4.8,[[1280,0,2048,0],[0,peach],[.3,rose],[.51,ice],[.69,ice],[.8,gold],[1,peach]],
    [1275,247],[1363,192],[1481,135],[1616,85],[1747,46],[1881,16],[1994,0],[2052,-4])
   ray(5.6,[[1290,0,2050,0],[0,peach],[.36,rose],[.5,peach],[.64,ice],[1,blue]],
    [1226,407],[1238,340],[1266,292],[1317,250],[1421,211],[1530,176],[1639,159],[1758,153],[1877,153],[1994,159],[2053,166])
   ray(5.8,[[0,236,0,742],[0,rose],[.28,peach],[.65,gold],[1,peach]],
    [1264,241],[1350,263],[1438,298],[1516,343],[1587,399],[1650,467],[1695,545],[1716,615],[1711,682],[1675,742])
   ray(8.8,[[1240,0,1690,0],[0,gold],[.35,peach],[.72,rose],[1,gold]],
    [1224,355],[1232,447],[1266,526],[1328,601],[1397,658],[1497,710],[1595,749],[1692,779])
   ray(4.3,peach,[1188,419],[1210,488],[1270,559],[1338,642],[1405,699],[1489,744])
   ray(4,[[0,374,0,833],[0,ice],[.53,ice],[.69,rose],[1,peach]],
    [1081,373],[1103,455],[1140,537],[1192,615],[1263,686],[1340,741],[1425,784],[1513,817],[1609,841])
   ray(3.5,peach,[1095,521],[1125,593],[1156,658],[1209,723],[1261,766])
   ray(3.3,peach,[1185,446],[1189,512],[1210,600],[1249,661],[1306,716])
   // Fade pulse endpoints into the original light at the two junctions
   // and where the artwork tapers into the horizon.
   const fade=makeSurface()
   fade.width=canvas.width;fade.height=canvas.height
   const mask=fade.getContext('2d')
   mask.scale(fade.width/2048,fade.height/997)
   for(const [x,y] of ends){
     const r=y>660?67:48
     const g=mask.createRadialGradient(x,y,0,x,y,r)
     g.addColorStop(0,'#000');g.addColorStop(.22,'#000d');g.addColorStop(1,'#0000')
     mask.fillStyle=g;mask.fillRect(x-r,y-r,r*2,r*2)
   }
   return {paths,fade}
 }
 return (ms,displayWidth,w)=>{
   if(!points)points=preparePoints(image)
   if(!banks)banks=prepareBanks(image)
   if(canvas.width!==w){canvas.width=w;canvas.height=Math.round(w*997/2048);routes=null}
   ctx.setTransform(w/2048,0,0,canvas.height/997,0,0)
   if(!routes)routes=prepare()
   ctx.clearRect(0,0,2048,997)
   ctx.lineCap=ctx.lineJoin='round'
   const t=ms*.001
   const size=Math.min(1.7,Math.max(1,700/displayWidth))
   for(const {width,tint,path,offset,spacing,speed} of routes.paths){
     const head=t*speed+offset*spacing
     const pulse=.5+.5*Math.cos(t*2.45+offset*6.28)
     const paint=(radius,colour,alpha)=>{
       ctx.lineWidth=width*radius*size
       ctx.globalAlpha=alpha;ctx.strokeStyle=colour;ctx.stroke(path)
     }
     ctx.setLineDash([])
     paint(4.9,tint,.035+.05*pulse)
     paint(2.2,tint,.06+.14*pulse)
     paint(.62,'#fffefb',.12+.24*pulse)
     // Aligned, feathered bands wrap around the curved path by distance.
     for(let k=0;k<7;k++){
       const span=spacing*(.59-.087*k)
       ctx.setLineDash([span,spacing-span])
       ctx.lineDashOffset=span*.5-head
       paint(8-k*.95,tint,.06+.018*k)
       paint(1.5-.145*k,'#fffefa',.09+.045*k)
     }
   }
   ctx.globalAlpha=1;ctx.setLineDash([])
   ctx.globalCompositeOperation='destination-out'
   ctx.drawImage(routes.fade,0,0,2048,997)
   ctx.globalCompositeOperation='destination-over'
   points(ctx,t)
   banks(ctx,t)
   ctx.globalCompositeOperation='source-over'
 }
}

if(typeof document==='undefined'){
  let render,layer
  self.onmessage=({data})=>{
    if(data.source){
      layer=new OffscreenCanvas(1,1)
      render=createSkyRenderer(layer,data.source)
      return
    }
    render(data.ms,data.displayWidth,data.width)
    const bitmap=layer.transferToImageBitmap()
    self.postMessage(bitmap,[bitmap])
  }
}
