# Nivelul "VMAX Test": pista si hala scoase exact din jocul de test (repo kart-vmax-recreat), cu asfaltul, bordurile,
# parapetele si podeaua coapte in texturi, plus lumina din lampile lui. E un nivel separat: VMAX_Titan ramane cum era.
import json
import os
import unreal
import vmax_hala as h

DOSAR = h.RAD + '/Test'
GLB = 'VMAX_Test.glb'
LUMENI_LAMPA = 8100.0          # o lampa din tavan la intensitate 1; schimba aici daca hala e prea intunecata sau prea luminata
LUMENI_POD = 2500.0            # o lampa de sub etaj


def _import_scena(pas):
    active = h._active(DOSAR, unreal.StaticMesh) if unreal.EditorAssetLibrary.does_directory_exist(DOSAR) else {}
    f = os.path.join(h.SURSE, 'Modele', GLB)
    if not os.path.exists(f):
        raise RuntimeError('Lipseste fisierul ' + f)
    nume = h._numele_din_glb(f)
    if len(active) < len(nume):
        pas('Import ' + GLB + ' (pista, hala, texturi; poate dura cateva minute)')
        for metoda in (h._importa, h._importa_interchange):
            try:
                metoda(f, DOSAR)
            except Exception as ex:
                h.atentie('import prin %s: %s' % (metoda.__name__, ex))
            active = h._active(DOSAR, unreal.StaticMesh)
            if active:
                break
    if not active:
        raise RuntimeError('Scena nu s-a importat. Vezi mesajele din Output Log.')
    if len(active) < len(nume):
        h.atentie('s-au importat %d din %d bucati de scena' % (len(active), len(nume)))
    return active


def _nivel():
    baza, i, cale = h.RAD + '/Harti/VMAX_Test', 1, h.RAD + '/Harti/VMAX_Test'
    while unreal.EditorAssetLibrary.does_asset_exist(cale):
        i += 1
        cale = '%s_%d' % (baza, i)
    if not unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).new_level(cale):
        raise RuntimeError('Nu am putut crea nivelul ' + cale)
    return cale


def _imagine():
    """Aceeasi camera, ceata si claritate ca in nivelul principal; materialele vin din model, nu se inlocuiesc."""
    import vmax_imagine as im
    im._textura.cache = None
    p = im.PROFILE['max']
    pasi = [('costumul pilotului', im._pilot), ('lampi', im._lumini), ('camera', lambda: im._camera(p)),
            ('ceata', lambda: im._ceata(p)), ('claritate', lambda: im._claritate(p))]
    if unreal.EditorAssetLibrary.does_directory_exist(h.RAD + '/Hala'):          # uzura kartului foloseste texturile halei vechi
        pasi.insert(1, ('uzura kartului', im._kart_folosit))
    for nume, pas in pasi:
        try:
            pas()
        except Exception as ex:
            h.atentie('%s: %s' % (nume, str(ex).split('\n')[0]))


def construieste():
    del h.avertismente[:]
    with open(os.path.join(h.SURSE, 'test.json'), encoding='utf-8') as f:
        d = json.load(f)
    with open(os.path.join(h.SURSE, 'pozitii.json'), encoding='utf-8') as f:
        poz = json.load(f)                                     # pista e aceeasi, deci linia de start e aceeasi
    with unreal.ScopedSlowTask(9, 'VMAX Test') as bara:
        bara.make_dialog(True)

        def pas(t):
            h.spune(t)
            bara.enter_progress_frame(1, t)

        scena = _import_scena(pas)
        pas('Kartul si pilotul V10')
        kart = h.importa(h.spune, tuple(m for m in h.MODELE if m[0] != 'VMAX_Hala.glb'))
        pas('Nanite')
        h._nanite(scena)
        h._nanite(kart)
        pas('Nivel nou')
        cale = _nivel()
        pas('Asez pista si hala')
        for n, a in sorted(scena.items()):
            h._pune_model(a, n, 'Test/' + (n.split('_')[3] if n.count('_') > 2 else 'Scena'))
        pas('Aprind lampile')
        for i, (x, y, z, v) in enumerate(d['lamps']):
            if v > 0:
                h._lumina('Lumina_%03d' % (i + 1), h.loc(x, y - 0.06, z), 0.0, LUMENI_LAMPA * v, 1800.0, 'Lumina/Hala')
        for i, (x, y, z, r) in enumerate(d['under']):
            h._lumina('Lumina_Pod_%02d' % (i + 1), h.loc(x, y - 0.06, z), r * 57.2958, LUMENI_POD, 700.0, 'Lumina/Pod')
        pas('Karturile')
        for i, (x, y, z, r) in enumerate(d['park']):
            h._kart_expus(kart, h.loc(x, y, z), r, 'Kart_parcat_%d' % (i + 1))
        p, r = h._start(poz)
        if not h.pune_kartul(intreaba=False):
            h._kart_expus(kart, p, r, 'Kart_start', cu_pilot=True)
        unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(
            unreal.Vector(p.x, p.y, 170), h.unghi(r, -6.0))
        pas('Camera, aer, claritate')
        _imagine()
        pas('Salvez')
        unreal.EditorAssetLibrary.save_directory(h.RAD, only_if_is_dirty=True, recursive=True)
        unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
        h._harta_implicita(cale)
    t = 'Nivelul e gata: %s\n%d bucati de scena.' % (cale, len(scena))
    if not h._clasa('VmaxKartPawn'):
        t += '\n\nFizica nu e compilata: inchide Unreal, ruleaza Compileaza_fizica.bat, apoi VMAX > Pune kartul care se conduce.'
    if h.avertismente:
        t += '\n\n%d avertismente:\n- %s' % (len(h.avertismente), '\n- '.join(h.avertismente[:8]))
    t += '\n\nAsteapta sa se termine shaderele (dreapta jos), apoi apasa Play.'
    unreal.EditorDialog.show_message('VMAX Test', t, unreal.AppMsgType.OK)
