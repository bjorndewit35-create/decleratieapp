/** True in de build die als Claude-artifact wordt gepubliceerd (`npm run build:artifact`). */
export const IS_ARTIFACT = import.meta.env.MODE === 'artifact'

/** Printen (en dus "Opslaan als PDF") is in een artifact niet mogelijk. */
export const CAN_PRINT = !IS_ARTIFACT
