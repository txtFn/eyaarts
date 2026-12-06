import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
export const adminUid = 'et7kd6PE7KafPjffwvB5EXRgeBF2';
export const app = initializeApp({apiKey:'AIzaSyDzYr9E1oiDa3SlDL3q0-DaLFxfvPcSZt4',authDomain:'eyaarts-38d1c.firebaseapp.com',projectId:'eyaarts-38d1c',storageBucket:'eyaarts-38d1c.firebasestorage.app',messagingSenderId:'447302181782',appId:'1:447302181782:web:8c09333257ed9d3f0673b7'});
export const auth = getAuth(app);
export const db = getFirestore(app);
