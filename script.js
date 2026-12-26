
// ==========================================
// 1. SUPABASE CONNECTION
// ==========================================

const SUPABASE_URL =
  "https://lajpvdmxgpdegaynxtye.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_OSWBTsEo_SQ1qy6KJDzdlQ_gPB3ADu5";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

console.log("Supabase connected");

// ==========================================
// 2. GLOBAL VARIABLES
// ==========================================

let currentUser = null;
let currentShopkeeper = null;

let userLat = null;
let userLng = null;

let shopLat = null;
let shopLng = null;

let map = null;
let userMarker = null;

let shopMarkers = [];
let selectedShopMarker = null;
let routeLayer = null;

let selectingShopLocation = false;

let registeredShops = [];
let nearbyShops = [];

let editingShopId = null;

const isRegistrationPage =
  window.location.pathname.endsWith("register.html");

const isShopkeeperPage =
  window.location.pathname.endsWith("shopkeeper.html");

// ==========================================
// 3. GOOGLE LOGIN
// ==========================================

async function signInWithGoogle() {

  const authMessage =
    document.getElementById("authMessage");

  if (authMessage) {
    authMessage.textContent =
      "Opening Google login...";
  }

  const { error } =
    await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo:
          window.location.origin +
          window.location.pathname
      }
    });

  if (error) {
    console.error(error);

    if (authMessage) {
      authMessage.textContent =
        "Login failed: " + error.message;
    } else {
      alert("Google login failed: " + error.message);
    }
  }
}

// ==========================================
// 4. LOGOUT
// ==========================================

async function logoutShopkeeper() {

  const { error } =
    await supabaseClient.auth.signOut();

  if (error) {
    alert("Logout failed: " + error.message);
    return;
  }

  currentUser = null;
  currentShopkeeper = null;
  registeredShops = [];

  window.location.href = "index.html";
}

function logout() {
  logoutShopkeeper();
}

// ==========================================
// 5. AUTHENTICATION
// ==========================================

async function initializeAuthentication() {

  supabaseClient.auth.onAuthStateChange(
    (event, session) => {

      currentUser = session?.user || null;

      console.log("Auth event:", event);

      if (event === "SIGNED_OUT") {
        currentShopkeeper = null;
        registeredShops = [];
      }

      setTimeout(async () => {

        if (currentUser) {
          await handleAuthenticatedUser();
        } else {
          await showLoginPage();
        }

      }, 0);
    }
  );

  const { data, error } =
    await supabaseClient.auth.getSession();

  if (error) {
    console.error("Session error:", error);
    return;
  }

  currentUser = data.session?.user || null;

  if (currentUser) {
    await handleAuthenticatedUser();
  } else {
    await showLoginPage();
  }
}

// ==========================================
// 6. SHOW LOGIN PAGE
// ==========================================

async function showLoginPage() {

  if (isShopkeeperPage) {
    const dashboard =
      document.getElementById("dashboard");

    const googleLogin =
      document.getElementById("googleLogin");

    if (dashboard) dashboard.style.display = "none";
    if (googleLogin) googleLogin.style.display = "block";

    return;
  }

  if (isRegistrationPage) {

  const googleLogin =
    document.getElementById("googleLogin");

  const registrationForm =
    document.getElementById("registrationForm");

  const dashboard =
    document.getElementById("dashboard");

  if (googleLogin) {
    googleLogin.style.display = "block";
  }

  if (registrationForm) {
    registrationForm.style.display = "none";
  }

  if (dashboard) {
    dashboard.style.display = "none";
  }

  return;
}
}

// ==========================================
// 7. HANDLE AUTHENTICATED USER
// ==========================================

async function handleAuthenticatedUser() {

  if (!currentUser) return;

  console.log(
    "Authenticated:",
    currentUser.email
  );

  if (isShopkeeperPage || isRegistrationPage) {
    const googleLogin =
      document.getElementById("googleLogin");

    if (googleLogin) {
      googleLogin.style.display = "none";
    }

    await loadDashboard();
  }
}

// ==========================================
// 8. INITIALIZE MAP
// ==========================================

function initializeMap() {

  const mapElement =
    document.getElementById("map");

  if (!mapElement) {
    console.log("Map element not found on this page.");
    return;
  }

  if (typeof L === "undefined") {
    console.error("Leaflet is not loaded.");
    return;
  }

  if (map) {
    map.invalidateSize();
    return;
  }

  map = L.map(mapElement).setView(
    [17.385, 78.4867],
    13
  );

  L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
      attribution:
        "&copy; OpenStreetMap contributors",
      maxZoom: 19
    }
  ).addTo(map);

  map.on("click", function(event) {

    if (!selectingShopLocation) return;

    shopLat = event.latlng.lat;
    shopLng = event.latlng.lng;

    if (selectedShopMarker) {
      map.removeLayer(selectedShopMarker);
    }

    selectedShopMarker = L.marker([
      shopLat,
      shopLng
    ])
      .addTo(map)
      .bindPopup("Selected shop location")
      .openPopup();

    const help =
      document.getElementById("locationHelp");

    if (help) {
      help.textContent =
        "Shop location selected successfully.";
    }

    selectingShopLocation = false;
  });

  setTimeout(() => {
    if (map) {
      map.invalidateSize();
    }
  }, 300);

  console.log("Map initialized successfully.");
}

// ==========================================
// 9. CURRENT LOCATION
// ==========================================

function getCurrentLocation() {

  if (!navigator.geolocation) {
    alert("Location is not supported by this browser.");
    return;
  }

  const shopList =
    document.getElementById("shopList");

  if (shopList) {
    shopList.innerHTML =
      "<p>Detecting your location...</p>";
  }

  navigator.geolocation.getCurrentPosition(

    function(position) {

      userLat = position.coords.latitude;
      userLng = position.coords.longitude;

      if (map) {

        map.setView(
          [userLat, userLng],
          16
        );

        if (userMarker) {
          map.removeLayer(userMarker);
        }

        userMarker = L.marker([
          userLat,
          userLng
        ])
          .addTo(map)
          .bindPopup("Your current location")
          .openPopup();
      }

      loadNearbyShops();
    },

    function(error) {

      console.error("Location error:", error);

      if (error.code === 1) {
        alert("Please allow location permission.");
      } else if (error.code === 3) {
        alert("Location request timed out. Try again.");
      } else {
        alert("Unable to detect your location.");
      }
    },

    {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0
    }
  );
}

// ==========================================
// 10. LOAD SHOPS FROM SUPABASE
// ==========================================

async function loadDatabaseShops() {

  const { data, error } = await supabaseClient
    .from("shops")
    .select("*");

  if (error) {
    console.error("Shop loading error:", error);
    throw error;
  }

  return data || [];
}

// ==========================================
// 11. LOAD NEARBY SHOPS
// ==========================================

async function loadNearbyShops() {

  if (userLat === null || userLng === null) {
    return;
  }

  const shopList =
    document.getElementById("shopList");

  if (shopList) {
    shopList.innerHTML =
      "<p>Finding nearby shops...</p>";
  }

  try {

    const databaseShops =
      await loadDatabaseShops();

    const registeredNearby = databaseShops
      .filter(shop => {

        if (
          shop.latitude == null ||
          shop.longitude == null
        ) {
          return false;
        }

        const distance = getDistance(
          userLat,
          userLng,
          Number(shop.latitude),
          Number(shop.longitude)
        );

        return distance <= 100;
      })
      .map(shop => ({

        ...shop,

        name: shop.shop_name,
        category: shop.category || "Shop",

        lat: Number(shop.latitude),
        lng: Number(shop.longitude),

        source: "database"
      }));

    nearbyShops = [...registeredNearby];

    displayShops();

  } catch (error) {

    console.error(error);

    if (shopList) {
      shopList.innerHTML =
        "<p>Could not load shops. Please try again.</p>";
    }
  }
}

// ==========================================
// 12. DISTANCE CALCULATION
// ==========================================

function getDistance(lat1, lon1, lat2, lon2) {

  const R = 6371;

  const dLat =
    (lat2 - lat1) * Math.PI / 180;

  const dLon =
    (lon2 - lon1) * Math.PI / 180;

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;

  return R * 2 * Math.atan2(
    Math.sqrt(a),
    Math.sqrt(1 - a)
  );
}

// ==========================================
// 13. SAFE TEXT
// ==========================================

function escapeHTML(value) {

  return String(value).replace(
    /[&<>"']/g,
    character => {

      const replacements = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      };

      return replacements[character];
    }
  );
}

// ==========================================
// 14. FORMAT STATUS
// ==========================================

function formatStatus(status) {

  if (!status) return "Unknown";

  return String(status)
    .replace(/_/g, " ")
    .replace(/\b\w/g, letter =>
      letter.toUpperCase()
    );
}

// ==========================================
// 15. DISPLAY SHOPS
// ==========================================

function displayShops() {

  const shopList =
    document.getElementById("shopList");

  if (!shopList) return;

  shopMarkers.forEach(marker => {
    if (map) {
      map.removeLayer(marker);
    }
  });

  shopMarkers = [];

  if (nearbyShops.length === 0) {
    shopList.innerHTML =
      "<p>No nearby shops found.</p>";
    return;
  }

  shopList.innerHTML = "";

  nearbyShops.forEach(shop => {

    if (map) {

      const marker = L.marker([
        shop.lat,
        shop.lng
      ])
        .addTo(map)
        .bindPopup(
          `<b>${escapeHTML(shop.name)}</b><br>
           ${escapeHTML(shop.category)}`
        );

      shopMarkers.push(marker);
    }

    const card =
      document.createElement("div");

    card.className = "shop-card";

    const title =
      document.createElement("h3");

    title.textContent = shop.name;

    const category =
      document.createElement("p");

    category.textContent = shop.category;

    const status =
      document.createElement("p");

    status.textContent =
      "Status: " + formatStatus(shop.status);

    const button =
      document.createElement("button");

    button.className = "primary";
    button.textContent = "Get Directions";

    button.onclick = () => {
      getDirections(shop.lat, shop.lng);
    };

    card.append(
      title,
      category,
      status,
      button
    );

    shopList.appendChild(card);
  });
}

// ==========================================
// 16. SEARCH SHOPS
// ==========================================

function searchShops() {

  const searchInput =
    document.getElementById("searchInput");

  if (!searchInput) return;

  const search =
    searchInput.value.trim().toLowerCase();

  const filtered = nearbyShops.filter(shop =>

    String(shop.name || "")
      .toLowerCase()
      .includes(search) ||

    String(shop.category || "")
      .toLowerCase()
      .includes(search)
  );

  const shopList =
    document.getElementById("shopList");

  if (!shopList) return;

  shopList.innerHTML = "";

  if (filtered.length === 0) {
    shopList.innerHTML =
      "<p>No matching shops found.</p>";
    return;
  }

  filtered.forEach(shop => {

    const card =
      document.createElement("div");

    card.className = "shop-card";

    const title =
      document.createElement("h3");

    title.textContent = shop.name;

    const category =
      document.createElement("p");

    category.textContent = shop.category;

    const status =
      document.createElement("p");

    status.textContent =
      "Status: " + formatStatus(shop.status);

    const button =
      document.createElement("button");

    button.textContent = "Get Directions";
    button.className = "primary";

    button.onclick = () =>
      getDirections(shop.lat, shop.lng);

    card.append(
      title,
      category,
      status,
      button
    );

    shopList.appendChild(card);
  });
}

// ==========================================
// 17. DIRECTIONS
// ==========================================

async function getDirections(
  destinationLat,
  destinationLng
) {

  if (userLat === null || userLng === null) {
    alert("Please detect your location first.");
    return;
  }

  const details =
    document.getElementById("routeDetails");

  const info =
    document.getElementById("routeInfo");

  if (!details || !info) return;

  details.textContent = "Finding route...";
  info.style.display = "block";

  try {

    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${userLng},${userLat};${destinationLng},${destinationLat}` +
      "?overview=full&geometries=geojson";

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Route unavailable");
    }

    const data = await response.json();

    if (!data.routes?.length) {
      throw new Error("No route found");
    }

    const route = data.routes[0];

    if (routeLayer && map) {
      map.removeLayer(routeLayer);
    }

    if (map) {

      routeLayer = L.geoJSON(route.geometry, {
        style: {
          color: "#16834b",
          weight: 6
        }
      }).addTo(map);

      map.fitBounds(routeLayer.getBounds(), {
        padding: [30, 30]
      });
    }

    details.textContent =
      "Distance: " +
      (route.distance / 1000).toFixed(2) +
      " km | Estimated time: " +
      Math.round(route.duration / 60) +
      " minutes.";

  } catch (error) {

    console.error(error);

    details.textContent =
      "Could not find a route.";
  }
}

// ==========================================
// 18. CLEAR ROUTE
// ==========================================

function clearRoute() {

  if (routeLayer && map) {
    map.removeLayer(routeLayer);
    routeLayer = null;
  }

  const details =
    document.getElementById("routeDetails");

  const info =
    document.getElementById("routeInfo");

  if (details) {
    details.textContent = "";
  }

  if (info) {
    info.style.display = "none";
  }
}

// ==========================================
// 19. SELECT SHOP LOCATION
// ==========================================

function enableMapSelection() {

  if (!map) {
    alert("Map is not ready.");
    return;
  }

  selectingShopLocation = true;

  const help =
    document.getElementById("locationHelp");

  if (help) {
    help.textContent =
      "Tap on the map to select your shop location.";
  }
}

// ==========================================
// 20. USE CURRENT LOCATION FOR SHOP
// ==========================================

function useShopLocation() {

  if (!navigator.geolocation) {
    alert("Location is not supported.");
    return;
  }

  navigator.geolocation.getCurrentPosition(

    position => {

      shopLat = position.coords.latitude;
      shopLng = position.coords.longitude;

      if (map) {

        map.setView(
          [shopLat, shopLng],
          17
        );

        if (selectedShopMarker) {
          map.removeLayer(selectedShopMarker);
        }

        selectedShopMarker = L.marker([
          shopLat,
          shopLng
        ])
          .addTo(map)
          .bindPopup("Your shop location")
          .openPopup();
      }

      const help =
        document.getElementById("locationHelp");

      if (help) {
        help.textContent =
          "Shop location selected successfully.";
      }
    },

    error => {

      console.error(error);

      alert(
        "Unable to get shop location. Check location permission."
      );
    },

    {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0
    }
  );
}

// ==========================================
// 21. REGISTER OR UPDATE SHOP
// ==========================================

function setupShopForm() {

  const shopForm =
    document.getElementById("shopForm");

  if (!shopForm || shopForm.dataset.initialized) {
    return;
  }

  shopForm.dataset.initialized = "true";

  shopForm.addEventListener(
    "submit",
    async function(event) {

      event.preventDefault();

      if (!currentUser) {
        alert("Please login with Google before registering.");
        return;
      }

      const name =
        document.getElementById("shopName").value.trim();

      const ownerName =
        document.getElementById("ownerName").value.trim();

      const address =
        document.getElementById("shopAddress").value.trim();

      const category =
        document.getElementById("shopCategory").value;

      const phone =
        document.getElementById("shopPhone").value.trim();

      const status =
        document.getElementById("shopStatus").value.toLowerCase();

      const message =
        document.getElementById("message");

      if (!name || !ownerName || !address || !phone) {
        if (message) {
          message.textContent =
            "Please complete all required fields.";
        }
        return;
      }

      if (!/^[0-9]{10}$/.test(phone)) {
        if (message) {
          message.textContent =
            "Enter a valid 10-digit phone number.";
        }
        return;
      }

      if (shopLat === null || shopLng === null) {
        if (message) {
          message.textContent =
            "Please select your shop location first.";
        }
        return;
      }

      if (message) {
        message.textContent = "Saving shop...";
      }

      try {

        const profile = {

          id: currentUser.id,
          owner_id: currentUser.id,
          email: currentUser.email,

          shop_name: name,
          owner_name: ownerName,

          address: address,
          phone: phone,

          latitude: shopLat,
          longitude: shopLng,

          status: status
        };

        const {
          data: profileData,
          error: profileError
        } = await supabaseClient
          .from("shopkeepers")
          .upsert(profile, {
            onConflict: "id"
          })
          .select()
          .single();

        if (profileError) {
          throw profileError;
        }

        currentShopkeeper = profileData;

        const shopData = {

          shopkeeper_id: currentUser.id,

          shop_name: name,
          category: category,

          address: address,

          latitude: shopLat,
          longitude: shopLng,

          status: status
        };

        let result;

        if (editingShopId) {

          result = await supabaseClient
            .from("shops")
            .update(shopData)
            .eq("id", editingShopId)
            .eq("shopkeeper_id", currentUser.id);

        } else {

          result = await supabaseClient
            .from("shops")
            .insert(shopData);
        }

        if (result.error) {
          throw result.error;
        }

        if (message) {
          message.textContent =
            "Shop saved successfully!";
        }

        editingShopId = null;
        shopLat = null;
        shopLng = null;

        if (selectedShopMarker && map) {
          map.removeLayer(selectedShopMarker);
          selectedShopMarker = null;
        }

        shopForm.reset();

        await loadDashboard();

      } catch (error) {

        console.error("Registration error:", error);

        if (message) {
          message.textContent =
            "Could not save shop: " + error.message;
        }
      }
    }
  );
}

// ==========================================
// 22. LOAD SHOPKEEPER DASHBOARD
// ==========================================

async function loadDashboard() {

  if (!currentUser) return;

  const dashboard =
    document.getElementById("dashboard");

  const ownerShops =
    document.getElementById("ownerShops");

  const registrationForm =
    document.getElementById("registrationForm");

  if (!dashboard || !ownerShops) return;

  // LOAD SHOPKEEPER PROFILE

  const {
    data: profile,
    error: profileError
  } = await supabaseClient
    .from("shopkeepers")
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (profileError) {
    console.error(
      "Profile loading error:",
      profileError
    );
  }

  currentShopkeeper = profile || null;

  if (currentShopkeeper) {

    const ownerName =
      document.getElementById("ownerName");

    const shopAddress =
      document.getElementById("shopAddress");

    const shopPhone =
      document.getElementById("shopPhone");

    if (ownerName) {
      ownerName.value =
        currentShopkeeper.owner_name || "";
    }

    if (shopAddress) {
      shopAddress.value =
        currentShopkeeper.address || "";
    }

    if (shopPhone) {
      shopPhone.value =
        currentShopkeeper.phone || "";
    }
  }

  // LOAD REGISTERED SHOPS

  const { data, error } = await supabaseClient
    .from("shops")
    .select("*")
    .eq("shopkeeper_id", currentUser.id);

  if (error) {

    console.error("Dashboard error:", error);

    ownerShops.textContent =
      "Unable to load dashboard: " + error.message;

    return;
  }

  registeredShops = data || [];

  const googleLogin =
    document.getElementById("googleLogin");

  if (googleLogin) {
    googleLogin.style.display = "none";
  }

  dashboard.style.display = "block";
  ownerShops.innerHTML = "";

  // NO REGISTERED SHOP

  if (registeredShops.length === 0) {

    if (isShopkeeperPage) {
      window.location.href = "register.html";
      return;
    }

    dashboard.style.display = "none";

    if (registrationForm) {
      registrationForm.style.display = "block";
    }

    if (map) {
      setTimeout(() => map.invalidateSize(), 100);
    }

    return;
  }

  // SHOPS EXIST

  if (registrationForm) {
    registrationForm.style.display = "none";
  }

  // REGISTER ANOTHER SHOP BUTTON

  const addButton =
    document.createElement("button");

  addButton.type = "button";
  addButton.className = "primary full-width";

  addButton.textContent =
    "Register Another Shop";

  addButton.onclick = () => {

    editingShopId = null;

    const shopForm =
      document.getElementById("shopForm");

    if (shopForm) {
      shopForm.reset();
    }

    const ownerName =
      document.getElementById("ownerName");

    const shopAddress =
      document.getElementById("shopAddress");

    const shopPhone =
      document.getElementById("shopPhone");

    if (ownerName) {
      ownerName.value =
        currentShopkeeper?.owner_name || "";
    }

    if (shopAddress) {
      shopAddress.value =
        currentShopkeeper?.address || "";
    }

    if (shopPhone) {
      shopPhone.value =
        currentShopkeeper?.phone || "";
    }

    shopLat = null;
    shopLng = null;

    registrationForm.style.display = "block";
    dashboard.style.display = "none";

    if (map) {
      setTimeout(() => map.invalidateSize(), 100);
    }
  };

  ownerShops.appendChild(addButton);

  // DISPLAY REGISTERED SHOPS

  registeredShops.forEach(shop => {

    const card =
      document.createElement("div");

    card.className = "shop-card";

    const title =
      document.createElement("h3");

    title.textContent = shop.shop_name;

    const category =
      document.createElement("p");

    category.textContent =
      shop.category || "Shop";

    const address =
      document.createElement("p");

    address.textContent =
      shop.address || "";

    const status =
      document.createElement("p");

    status.textContent =
      "Current status: " +
      formatStatus(shop.status);

    const select =
      document.createElement("select");

    ["open", "closed"].forEach(value => {

      const option =
        document.createElement("option");

      option.value = value;
      option.textContent = formatStatus(value);

      select.appendChild(option);
    });

    select.value =
      (shop.status || "closed").toLowerCase();

    // UPDATE SHOP STATUS

    const updateButton =
      document.createElement("button");

    updateButton.className = "primary";
    updateButton.textContent = "Update Status";

    updateButton.onclick = async () => {

      const { error } = await supabaseClient
        .from("shops")
        .update({
          status: select.value
        })
        .eq("id", shop.id)
        .eq("shopkeeper_id", currentUser.id);

      if (error) {
        alert("Status update failed: " + error.message);
        return;
      }

      alert("Shop status updated!");

      await loadDashboard();
    };

    // EDIT SHOP

    const editButton =
      document.createElement("button");

    editButton.className = "secondary";
    editButton.textContent = "Edit Shop";

    editButton.onclick = () => {
      editShop(shop.id);
    };

    card.append(
      title,
      category,
      address,
      status,
      select,
      updateButton,
      editButton
    );

    ownerShops.appendChild(card);
  });
}

// ==========================================
// 23. EDIT SHOP
// ==========================================

function editShop(id) {

  const shop = registeredShops.find(
    item => item.id === id
  );

  if (!shop) return;

  editingShopId = shop.id;

  document.getElementById("shopName").value =
    shop.shop_name || "";

  document.getElementById("shopCategory").value =
    shop.category || "";

  document.getElementById("shopStatus").value =
    (shop.status || "closed").toLowerCase();

  document.getElementById("shopAddress").value =
    shop.address || "";

  document.getElementById("ownerName").value =
    currentShopkeeper?.owner_name || "";

  document.getElementById("shopPhone").value =
    currentShopkeeper?.phone || "";

  shopLat = Number(shop.latitude);
  shopLng = Number(shop.longitude);

  const registrationForm =
    document.getElementById("registrationForm");

  const dashboard =
    document.getElementById("dashboard");

  if (registrationForm) {
    registrationForm.style.display = "block";
  }

  if (dashboard) {
    dashboard.style.display = "none";
  }

  const help =
    document.getElementById("locationHelp");

  if (help) {
    help.textContent =
      "Existing shop location loaded.";
  }

  if (map) {

    map.setView(
      [shopLat, shopLng],
      17
    );

    if (selectedShopMarker) {
      map.removeLayer(selectedShopMarker);
    }

    selectedShopMarker = L.marker([
      shopLat,
      shopLng
    ])
      .addTo(map)
      .bindPopup("Shop location")
      .openPopup();

    setTimeout(() => map.invalidateSize(), 100);
  }

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });

  const message =
    document.getElementById("message");

  if (message) {
    message.textContent =
      "Edit your shop details and save.";
  }
}
// ==========================================
// 24. START APPLICATION
// ==========================================
async function startApplication() {

console.log("Starting Local Shop Finder...");

initializeMap();

setupShopForm();

await initializeAuthentication();

if (!isRegistrationPage && !isShopkeeperPage) {

const routeInfo =  
  document.getElementById("routeInfo");  
if (routeInfo) {  
  routeInfo.style.display = "none";  
}  

getCurrentLocation();

}
}

// ==========================================
// 25. APPLICATION STARTUP
// ==========================================

if (document.readyState === "loading") {

  document.addEventListener(
    "DOMContentLoaded",
    startApplication,
    { once: true }
  );

} else {

  startApplication();
}

