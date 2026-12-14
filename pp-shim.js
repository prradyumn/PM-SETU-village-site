// N8AO's bundle imports Pass from the 'postprocessing' library only for its N8AOPostPass, which this site never uses (it
// runs N8AOPass in three's EffectComposer). Mapping the import here saves loading that 600 KB library before the first frame.
export class Pass {}
