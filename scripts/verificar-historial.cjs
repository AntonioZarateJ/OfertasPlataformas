const {createFirestoreHistory}=require('../history-firestore.cjs');

(async()=>{
    const remote=createFirestoreHistory();
    if(!remote) {
        console.log('Historial en archivo local. Configura GOOGLE_APPLICATION_CREDENTIALS en el servidor para conservarlo en Firestore.');
        process.exitCode=1;
        return;
    }
    try {
        const rows=await remote.tracked({cleanup:false});
        console.log('Lectura de Firestore correcta. Registros de precios disponibles en la consulta: '+rows.length+'.');
    } catch {
        console.error('No se pudo leer el historial de Firestore. Revisa la cuenta de servicio, el proyecto y los permisos Cloud Datastore User.');
        process.exitCode=1;
    }
})();
