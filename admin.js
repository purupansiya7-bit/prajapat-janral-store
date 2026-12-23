
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,signInWithEmailAndPassword,sendPasswordResetEmail,onAuthStateChanged,signOut,setPersistence,browserSessionPersistence} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,collection,getDocs,addDoc,doc,updateDoc,deleteDoc} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {firebaseConfig} from "./firebase-config.js";

const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),$=s=>document.querySelector(s),money=n=>"₹"+Number(n||0).toLocaleString("en-IN");
await setPersistence(auth,browserSessionPersistence);

$("#login-form").onsubmit=async e=>{
 e.preventDefault();
 const f=new FormData(e.currentTarget);
 try{await signInWithEmailAndPassword(auth,f.get("email"),f.get("password"));$("#login-msg").textContent=""}
 catch(err){$("#login-msg").textContent="Login नहीं हुआ। Email और Password जाँचें।"}
};

$("#forgot").onclick=async()=>{
 const email=$("#login-form").elements.email.value;
 if(!email){$("#login-msg").textContent="पहले Email लिखें।";return}
 try{await sendPasswordResetEmail(auth,email);$("#login-msg").textContent="Password बदलने का लिंक Email पर भेज दिया गया।"}
 catch(e){$("#login-msg").textContent="Email भेजने में समस्या आई।"}
};

$("#logout").onclick=()=>signOut(auth);


onAuthStateChanged(auth,u=>{
 const ADMIN_UID="bBLwXdOrF6ZKlZTee6au2lwzrZQ2";
 const ok=!!u && u.uid===ADMIN_UID;

 $("#login-card").hidden=ok;
 $("#dashboard").hidden=!ok;

 if(ok){
   $("#admin-email").textContent=u.email;
   showTab("orders");
 }
 else if(u){
   alert("आपको Admin Panel की अनुमति नहीं है।");
   signOut(auth);
 }
});


document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>showTab(b.dataset.tab));

const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

async function showTab(tab){
 const root=$("#admin-content");
 root.innerHTML="लोड हो रहा है...";

 if(tab==="orders"){
  const snap=await getDocs(collection(db,"orders"));
  const rows=snap.docs.map(d=>({id:d.id,...d.data()}))
   .filter(o=>Date.now()-new Date(o.createdAt).getTime()<30*86400000)
   .sort((a,b)=>b.createdAt.localeCompare(a.createdAt));

  root.innerHTML=`<h2>पिछले 30 दिनों के ऑर्डर</h2>`+
   (rows.length?rows.map(o=>`
    <div class="admin-card">
     <b>${esc(o.customerName)} · ${esc(o.phone)}</b>
     <p>${o.items.map(i=>`${esc(i.name)} (${esc(i.pack)}) × ${i.qty}`).join("<br>")}</p>
     <p>पता: ${esc(o.address)} | कुल: <b>${money(o.total)}</b> | <span class="status">${esc(o.status)}</span></p>
     <div class="admin-actions">
      <button class="secondary" data-status="${o.id}|Confirmed">Confirm</button>
      <button class="secondary" data-status="${o.id}|Completed">Complete</button>
      <button class="danger" data-status="${o.id}|Cancelled">Cancel</button>
     </div>
    </div>`).join(""):'<p>अभी कोई ऑर्डर नहीं है।</p>');

  root.querySelectorAll("[data-status]").forEach(b=>b.onclick=async()=>{
   const [id,status]=b.dataset.status.split("|");
   const snap=rows.find(x=>x.id===id);
   if(status==="Confirmed"&&snap.status!=="Confirmed"){
    for(const item of snap.items){
     const pr=doc(db,"products",item.productId);
     const {getDoc}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
     const p=await getDoc(pr);
     if(p.exists())await updateDoc(pr,{stock:Math.max(0,Number(p.data().stock||0)-item.qty)});
    }
   }
   await updateDoc(doc(db,"orders",id),{status});
   showTab("orders");
  });
 }

 if(tab==="products"){
  const [ps,cs]=await Promise.all([
   getDocs(collection(db,"products")),
   getDocs(collection(db,"categories"))
  ]);
  const cats=cs.docs.map(d=>({id:d.id,...d.data()}));

  root.innerHTML=`
   <h2>सामान जोड़ें</h2>
   <form id="add-product">
    <div class="admin-grid">
     <label>सामान का नाम<input name="name" required></label>
     <label>फोटो URL<input name="photo" placeholder="फोटो का लिंक"></label>
     <label>कैटेगरी<select name="categoryId">
      ${cats.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("")}
     </select></label>
     <label>स्टॉक<input name="stock" type="number" min="0" required></label>
     <label>पैक (जैसे 250 ग्राम)<input name="pack" required></label>
     <label>कीमत (₹)<input name="price" type="number" min="0" required></label>
    </div>
    <button class="primary">सामान जोड़ें</button>
   </form>
   <h2>मौजूदा सामान</h2>`+
   ps.docs.map(d=>{
    const p=d.data();
    return `
     <div class="cart-row">
      <div>
       <b>${esc(p.name)}</b>
       <small>स्टॉक: ${p.stock} · ${p.visible===false?"Hidden":"Shown"}</small>
      </div>
      <div class="admin-actions">
       <button class="secondary" data-edit="${d.id}">Edit</button>
       <button class="secondary" data-toggle="${d.id}|${p.visible===false?"true":"false"}">${p.visible===false?"Show":"Hide"}</button>
      </div>
     </div>`;
   }).join("");

  $("#add-product").onsubmit=async e=>{
   e.preventDefault();
   const f=new FormData(e.currentTarget);
   await addDoc(collection(db,"products"),{
    name:f.get("name"),
    photo:f.get("photo"),
    categoryId:f.get("categoryId"),
    stock:Number(f.get("stock")),
    packs:[{label:f.get("pack"),price:Number(f.get("price"))}],
    visible:true,
    active:true
   });
   showTab("products");
  };

  root.querySelectorAll("[data-edit]").forEach(b=>b.onclick=async()=>{
   const id=b.dataset.edit;
   const p=ps.docs.find(d=>d.id===id).data();

   const name=prompt("सामान का नया नाम:",p.name||"");
   if(name===null)return;

   const photo=prompt("फोटो का नया URL:",p.photo||"");
   if(photo===null)return;

   const stock=prompt("नया स्टॉक:",String(p.stock??0));
   if(stock===null)return;
   if(stock.trim()===""||!Number.isFinite(Number(stock))||Number(stock)<0){
    alert("सही स्टॉक संख्या लिखें।");return;
   }

   const packText=(p.packs||[]).map(x=>`${x.label}:${x.price}`).join(",");
   const packsInput=prompt("पैक और कीमत लिखें। उदाहरण: 250g:50,500g:90",packText);
   if(packsInput===null)return;

   const packs=packsInput.split(",").map(x=>{
    const parts=x.split(":");
    return {label:parts[0]?.trim(),price:Number(parts[1])};
   });

   if(!packs.length||packs.some(x=>!x.label||!Number.isFinite(x.price)||x.price<0)){
    alert("पैक और कीमत सही तरीके से लिखें।");return;
   }

   const catNames=cats.map((c,i)=>`${i+1}. ${c.name}`).join("\n");
   const catChoice=prompt("कैटेगरी का नंबर चुनें:\n"+catNames,
    String(Math.max(1,cats.findIndex(c=>c.id===p.categoryId)+1)));
   if(catChoice===null)return;

   const catIndex=Number(catChoice)-1;
   if(!Number.isInteger(catIndex)||!cats[catIndex]){
    alert("सही कैटेगरी नंबर चुनें।");return;
   }

   if(!name.trim()){alert("सामान का नाम खाली नहीं हो सकता।");return;}

   try{
    await updateDoc(doc(db,"products",id),{
     name:name.trim(),
     photo:photo.trim(),
     stock:Number(stock),
     packs,
     categoryId:cats[catIndex].id
    });
    alert("सामान सफलतापूर्वक बदल गया।");
    showTab("products");
   }catch(err){
    alert("सामान नहीं बदल पाया। Firebase Rules जाँचें।");
   }
  });

  root.querySelectorAll("[data-toggle]").forEach(b=>b.onclick=async()=>{
   const [id,v]=b.dataset.toggle.split("|");
   await updateDoc(doc(db,"products",id),{visible:v==="true"});
   showTab("products");
  });
 }

 if(tab==="categories"){
const cs=await getDocs(collection(db,"categories"));

root.innerHTML=`<h2>कैटेगरी जोड़ें</h2>
<form id="add-category">
<label>कैटेगरी का नाम<input name="name" required></label>
<button class="primary">कैटेगरी जोड़ें</button>
</form>
<h2>कैटेगरी सूची</h2>`+
cs.docs.map(d=>`
<div class="cart-row">
<b>${esc(d.data().name)}</b>
<div class="admin-actions">
<button class="secondary" data-edit="${d.id}">Edit</button>
<button class="danger" data-del="${d.id}">Delete</button>
</div>
</div>`).join("");

$("#add-category").onsubmit=async e=>{
e.preventDefault();
await addDoc(collection(db,"categories"),{
name:new FormData(e.currentTarget).get("name"),
visible:true
});
showTab("categories");
};

root.querySelectorAll("[data-edit]").forEach(b=>b.onclick=async()=>{
const id=b.dataset.edit;
const old=cs.docs.find(d=>d.id===id).data().name;
const name=prompt("नई कैटेगरी का नाम लिखें:",old);
if(name && name.trim()){
await updateDoc(doc(db,"categories",id),{name:name.trim()});
showTab("categories");
}
});

root.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{
if(confirm("कैटेगरी हटाएँ?")){
await deleteDoc(doc(db,"categories",b.dataset.del));
showTab("categories");
}
});
}

 if(tab==="reports"){
  const snap=await getDocs(collection(db,"orders"));
  const arr=snap.docs.map(d=>d.data()).filter(o=>o.status==="Completed");
  const now=new Date(),today=now.toISOString().slice(0,10),month=today.slice(0,7);
  const daily=arr.filter(o=>o.createdAt.slice(0,10)===today);
  const monthly=arr.filter(o=>o.createdAt.slice(0,7)===month);
  const total=x=>x.reduce((s,o)=>s+Number(o.total||0),0);

  root.innerHTML=`
   <h2>बिक्री रिपोर्ट</h2>
   <div class="admin-grid">
    <div><h3>आज</h3><p>कुल बिक्री: <b>${money(total(daily))}</b></p><p>ऑर्डर: ${daily.length}</p></div>
    <div><h3>इस महीने</h3><p>कुल बिक्री: <b>${money(total(monthly))}</b></p><p>ऑर्डर: ${monthly.length}</p></div>
   </div>
   <p class="tiny">रिपोर्ट केवल Completed ऑर्डर पर आधारित है।</p>`;
 }
}
