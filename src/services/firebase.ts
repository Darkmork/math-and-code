import { getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { environment } from '../environments/environment';

export const app = initializeApp(environment.firebase);
const studentProvisioningApp =
  getApps().find((firebaseApp) => firebaseApp.name === 'student-provisioning') ??
  initializeApp(environment.firebase, 'student-provisioning');

export const auth = getAuth(app);
export const studentProvisioningAuth = getAuth(studentProvisioningApp);
export const db = getFirestore(app);
