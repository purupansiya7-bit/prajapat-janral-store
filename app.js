import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, getDocs, query, where, addDoc, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig), db = getFirestore(app);
const STORE_PHONE = "919950902350";
const paymentSelect = document.querySelector("#payment-method");
const upiBox = document.querySelector("#upi-payment-box");

paymentSelect.addEventListener("change", () => {
  upiBox.hidden = paymentSelect.value !== "UPI";
});
const $ = s => document.querySelector(s);
let products = [], categories = [], cart = [], selectedCategory = "all", selectedProduct = null, searchTerm = "";
const money = n => "₹" + Number(n||0).toLocaleString("en-IN");
const safe = s => String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normalize = s =>
  String(s || "").toLowerCase().replace(/[\s\-_.\/,()]+/g, "");

function editDistance(a, b) {
  const dp = Array.from({length: b.length + 1}, (_, i) => i);

  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;

    for (let j = 1; j <= b.length; j++) {
      const old = dp[j];
      dp[j] = Math.min(
        dp[j] + 1,
        dp[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      prev = old;
    }
  }

  return dp[b.length];
}

function matchesSearch(name, query) {
  const n = normalize(name);
  const q = normalize(query);

  if (!q || n.includes(q)) return true;
  if (q.length < 4) return false;

  const words = String(name || "")
    .toLowerCase()
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean);

  return words.some(word =>
    editDistance(word, q) <= Math.max(1, Math.floor(q.length * 0.2))
  );
}
async function loadCatalog(){
  try{
    const [ps,cs] = await Promise.all([getDocs(collection(db,"products")),getDocs(collection(db,"categories"))]);
    products = ps.docs.map(d=>({id:d.id,...d.data()})).filter(p=>p.visible!==false && p.active!==false && Number(p.stock||0)>0);
    categories = cs.docs.map(d=>({id:d.id,...d.data()})).filter(c=>c.visible!==false);
    renderCategories(); renderProducts();
  }catch(e){$("#products").innerHTML='<p class="muted">सामान अभी लोड नहीं हो पाया। वेबसाइट की Firebase सेटिंग पूरी होने के बाद सामान दिखेगा।</p>';console.error(e)}
}
function renderCategories(){
  $("#categories").innerHTML = `<button class="chip ${selectedCategory==="all"?"active":""}" data-cat="all">सभी</button>`+
    categories.map(c=>`<button class="chip ${selectedCategory===c.id?"active":""}" data-cat="${c.id}">${safe(c.name)}</button>`).join("");
  $("#categories").querySelectorAll("button").forEach(b=>b.onclick=()=>{selectedCategory=b.dataset.cat;renderCategories();renderProducts()});
}

function renderProducts(){
  const list=products.filter(p=>
    (selectedCategory==="all"||p.categoryId===selectedCategory) &&
    matchesSearch(p.name, searchTerm)
  );

  $("#product-heading").textContent=searchTerm
    ? "खोज के परिणाम"
    : selectedCategory==="all"
      ? "सभी सामान"
      : (categories.find(c=>c.id===selectedCategory)?.name||"सामान");

  $("#item-count").textContent=list.length+" सामान";

  $("#products").innerHTML=list.length
    ? list.map(p=>`<article class="product" data-id="${p.id}">
        <img src="${safe(p.photo||"")}" alt="${safe(p.name)}" onerror="this.style.visibility='hidden'">
        <div class="product-info">
          <h3>${safe(p.name)}</h3>
          <p>${money(Math.min(...(p.packs||[]).map(x=>Number(x.price)||0)))} से शुरू</p>
        </div>
      </article>`).join("")
    : '<p class="muted">आपकी खोज से कोई सामान नहीं मिला।</p>';

  $("#products").querySelectorAll(".product").forEach(el=>
    el.onclick=()=>openProduct(el.dataset.id)
  );
}

function openProduct(id){
  selectedProduct=products.find(p=>p.id===id); if(!selectedProduct)return;
  $("#detail-image").src=selectedProduct.photo||"";$("#detail-name").textContent=selectedProduct.name;
  $("#detail-desc").textContent=selectedProduct.description||"";
  $("#pack-options").innerHTML=(selectedProduct.packs||[]).map((pk,i)=>`<div class="pack"><div><b>${safe(pk.label)}</b><div>${money(pk.price)}</div></div><button data-pack="${i}">टोकरी में जोड़ें</button></div>`).join("");
  $("#pack-options").querySelectorAll("button").forEach(b=>b.onclick=()=>{const pk=selectedProduct.packs[Number(b.dataset.pack)];addCart(selectedProduct,pk);$("#product-dialog").close()});
  $("#product-dialog").showModal();
}
function addCart(p,pk){const key=p.id+"_"+pk.label;const found=cart.find(x=>x.key===key);if(found)found.qty++;else cart.push({key,productId:p.id,name:p.name,photo:p.photo||"",pack:pk.label,price:Number(pk.price),qty:1});renderCart()}
function renderCart(){
  $("#cart-items").innerHTML=cart.length?cart.map((x,i)=>`<div class="cart-row"><div><b>${safe(x.name)}</b><small>${safe(x.pack)} · ${money(x.price)} × ${x.qty}</small></div><div class="qty"><button data-i="${i}" data-d="-1">−</button><b>${x.qty}</b><button data-i="${i}" data-d="1">+</button></div></div>`).join(""):'<p class="muted">अभी टोकरी खाली है।</p>';
  $("#cart-items").querySelectorAll("button").forEach(b=>b.onclick=()=>{const x=cart[+b.dataset.i];x.qty+=+b.dataset.d;if(x.qty<=0)cart.splice(+b.dataset.i,1);renderCart()});
  const sub=cart.reduce((s,x)=>s+x.price*x.qty,0);$("#subtotal").textContent=money(sub);
  const fee= 0;$("#delivery-fee").textContent=money(fee);$("#grand-total").textContent=money(sub+fee);$("#checkout-btn").disabled=!cart.length;
}
$("#checkout-btn").onclick=()=>$("#checkout-dialog").showModal();
$("#fulfillment").onchange=()=>{$("#address-wrap").style.display=$("#fulfillment").value==="delivery"?"block":"none";$("#address").required=$("#fulfillment").value==="delivery";renderCart()};
$("#fulfillment").dispatchEvent(new Event("change"));
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$("#"+b.dataset.close).close());
$("#checkout-form").onsubmit=async e=>{
  e.preventDefault();if(!cart.length)return;
  const f=new FormData(e.currentTarget), fulfillment=f.get("fulfillment"), sub=cart.reduce((s,x)=>s+x.price*x.qty,0), fee= 0;
  const payment = f.get("payment") || "Cash";
const order={customerName:f.get("name"),phone:f.get("phone"),fulfillment,address:fulfillment==="delivery"?f.get("address"):"दुकान से पिकअप",items:cart.map(x=>({...x})),subtotal:sub,deliveryFee:fee,total:sub+fee,payment:payment,status:"Pending",createdAt:new Date().toISOString()};  const lines=order.items.map(x=>`• ${x.name} (${x.pack}) × ${x.qty} = ${money(x.price*x.qty)}`).join("\n");
if (payment === "UPI") {
  const upiLink = `upi://pay?pa=Q212256574@ybl&pn=${encodeURIComponent("Prajapat Janral Store")}&am=${order.total.toFixed(2)}&cu=INR&tn=${encodeURIComponent("Order payment")}`;

  const qrBox = document.querySelector("#upi-qr");
  qrBox.innerHTML = "";

  new QRCode(qrBox, {
    text: upiLink,
    width: 220,
    height: 220
  });
}
  const msg=`नमस्ते Prajapat Janral Store,\nमुझे यह ऑर्डर करना है:\n${lines}\nसामान: ${money(sub)}\nडिलीवरी: ${money(fee)}\nकुल: ${money(sub+fee)}\nनाम: ${order.customerName}\nमोबाइल: ${order.phone}\nतरीका: ${fulfillment==="delivery"?"होम डिलीवरी":"दुकान से पिकअप"}\nपता: ${order.address}\nभुगतान: ${payment}${payment === "UPI" ? "भुगतान करने के बाद कृपया Screenshot WhatsApp पर भेजें।" : ""}कृपया ऑर्डर की पुष्टि करें।`;
try {
  await addDoc(collection(db,"orders"),order);
  alert("ऑर्डर Firebase में सेव हो गया!");
} catch(err) {
  console.error("Order save failed",err);
  alert("ऑर्डर सेव नहीं हुआ: " + err.message);
}
  if (payment === "UPI") {
  upiBox.hidden = false;
  document.querySelector("#upi-payment-box").scrollIntoView({ behavior: "smooth" });
  alert("QR कोड स्कैन करके भुगतान करें। भुगतान जाँचने के बाद दुकान ऑर्डर की पुष्टि करेगी।");
}
  window.open(`https://wa.me/${STORE_PHONE}?text=${encodeURIComponent(msg)}`,"_blank");

if (payment === "Cash") {
  cart = [];
  renderCart();
  $("#checkout-dialog").close();
  e.currentTarget.reset();
  $("#fulfillment").dispatchEvent(new Event("change"));
}
};
$("#search-input").addEventListener("input", e=>{
  searchTerm=e.target.value.trim();
  renderProducts();
});
let adminTapCount = 0;
let adminTapTimer;

$("#admin-secret").addEventListener("click", () => {
  adminTapCount++;

  if (adminTapCount === 2) {
    clearTimeout(adminTapTimer);
    adminTapCount = 0;
    window.location.href = "admin.html";
  } else {
    adminTapTimer = setTimeout(() => {
      adminTapCount = 0;
    }, 600);
  }
});
let welcomePlayed = false;

document.addEventListener("click", function() {
  if (welcomePlayed) return;
  welcomePlayed = true;

  const msg = new SpeechSynthesisUtterance(
    "प्रजापत जनरल स्टोर में आपका हार्दिक स्वागत है। आपको जो वस्तु चाहिए वो आप यहां से ले सकते है।"
  );

  msg.lang = "hi-IN";
  msg.rate = 0.9;
  msg.pitch = 1;

  window.speechSynthesis.speak(msg);
}, { once: true });
loadCatalog();
