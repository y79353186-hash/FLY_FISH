// 离线体验版复用小游戏的双槽存储，独立命名空间，永远不上传本机世界。
import {local} from '../mini/local.js'
export function session(){
  const play=local({
    getStorageSync:key=>localStorage.getItem('file-'+key),
    setStorageSync:(key,value)=>localStorage.setItem('file-'+key,value)
  })
  return {
    standalone:true,
    get active(){return localStorage.getItem('file-changming/v1/solo')!==null},
    async send(input){
      try{return await play(input)}
      catch(e){throw Object.assign(e,{status:400})}
    }
  }
}
