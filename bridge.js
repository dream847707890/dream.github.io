/* GPT All · GitHub Pages 静态镜像桥接
   GitHub Pages 只托管静态文件，Node 服务端接口仍由原站点提供（已开放 CORS）。
   本站所有 /api/ 与 /downloads/ 请求自动转发过去，因此聊天、邮箱、账号、下载等功能照常可用。 */
(function(){
  var O='https://a067473a40711b7b9.app.workbuddy.host', S='sharecode=J5ARSIYNDK', F=window.fetch;
  window.fetch=function(u,o){
    var s=String(u);
    if(s.charAt(0)==='/') s=O+s;
    if(s.indexOf(O)===0 && (s.indexOf('/api/')>-1 || s.indexOf('/downloads/')>-1) && s.indexOf('sharecode=')<0)
      s+=(s.indexOf('?')>-1?'&':'?')+S;
    return F.call(this,s,o);
  };
})();
