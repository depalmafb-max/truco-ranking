import { initializeApp } from 'firebase/app'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: "AIzaSyCQtZj0ynFG55S6bjilnV1cyN0eQ001n8I",
  authDomain: "truco-ranking.firebaseapp.com",
  databaseURL: "https://truco-ranking-default-rtdb.firebaseio.com",
  projectId: "truco-ranking",
  storageBucket: "truco-ranking.firebasestorage.app",
  messagingSenderId: "549780763078",
  appId: "1:549780763078:web:ed511d61c1e6bbb0ea42c7"
}

const app = initializeApp(firebaseConfig)
export const db = getFirestore(app)
