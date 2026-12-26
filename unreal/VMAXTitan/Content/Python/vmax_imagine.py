# Imaginea: materiale cu valori fizice reale, lumina alba, expunere fixa, claritate.
# Se aplica pe nivelul deschis, oricand si de cate ori vrei: VMAX > Imagine: calitate maxima / Imagine: mai rapida.
import os
import re
import unreal

RAD = '/Game/VMAX'
MAT = RAD + '/Materiale'
MEL = unreal.MaterialEditingLibrary

# ---------------------------------------------------------------- de aici se regleaza
LUMINA_K = 6500.0            # 6500 = alb neutru; mai mic = mai cald, mai mare = mai rece
LUMENI_HALA, LUMENI_POD = 9000.0, 1700.0
EXPUNERE = (4.2, 4.7)        # EV100: numere mai mari = imagine mai inchisa
PROFILE = {
    'max': dict(ecran=100, gi=2.0, reflexii=2.0, scena=2.0, blur=0.12),
    'rapid': dict(ecran=67, gi=1.0, reflexii=1.0, scena=1.0, blur=0.12),
}

# nume: (textura culoare, set PBR, culoare liniara, rugozitate, metal, putere normala, altele)
ALB = (1.0, 1.0, 1.0)
MATERIALE = {
    'M_Asfalt': (None, 'asphalt', (.052, .052, .054), .88, 0, 1.0, dict(variatie=.22, detaliu=.45, specular=.35)),
    'M_Podea_Beton': (None, 'concrete', (.13, .13, .133), .74, 0, .5, dict(variatie=.18, detaliu=.25, specular=.4)),
    'M_Beton_Negru': (None, 'concrete', (.045, .045, .048), .8, 0, .8, {}),
    'M_Plastic_Negru': (None, 'wall', (.022, .022, .023), .46, 0, .5, dict(doua_fete=True)),
    'M_Otel_Zincat': (None, 'steel', (.42, .43, .45), .36, 1, .35, {}),
    'M_Otel_Negru': (None, 'steel', (.028, .028, .031), .45, 0, .35, dict(doua_fete=True)),
    'M_Arc_Rosu': (None, 'steel', (.42, .02, .012), .36, 0, .25, {}),
    'M_Tabla_Neagra': (None, 'steel', (.03, .03, .034), .5, 0, .4, {}),
    'M_Vinil_Negru': (None, 'vinyl', (.022, .022, .024), .5, 0, .8, {}),
    'M_Vinil_Rosu': (None, 'vinyl', (.42, .022, .015), .46, 0, .8, {}),
    'M_Curea': (None, None, (.012, .012, .013), .7, 0, 0, {}),
    'M_Vopsea_Alba_Podea': (None, None, (.6, .6, .58), .65, 0, 0, {}),
    'M_Vopsea_Rosie_Podea': (None, None, (.34, .012, .008), .6, 0, 0, {}),
    'M_Bordura_Rosu': ('T_Vopsea_Rosie', None, (.62, .62, .62), .62, 0, 0, {}),
    'M_Bordura_Alb': ('T_Vopsea_Alba', None, (.70, .70, .68), .6, 0, 0, {}),
    'M_Parapet_Carouri': ('T_Parapet_Carouri', None, (.85, .85, .85), .48, 0, 0, dict(doua_fete=True)),
    'M_Parapet_Sageti': ('T_Parapet_Sageti', None, (.85, .85, .85), .48, 0, 0, dict(doua_fete=True)),
    'M_Parapet_Simplu': ('T_Parapet_Simplu', None, (.85, .85, .85), .48, 0, 0, dict(doua_fete=True)),
    'M_Bariera': ('T_Bariera', None, (.85, .85, .85), .5, 0, 0, dict(doua_fete=True)),
    'M_Linie_Sosire': ('T_Linie_Sosire', None, (.85, .85, .85), .65, 0, 0, {}),
    'M_Stalp_Carouri': ('T_Stalp_Carouri', None, (.85, .85, .85), .5, 0, 0, {}),
    'M_Logo_Pista': ('T_Logo_Pista', None, (.8, .8, .8), .65, 0, 0, dict(fel='masca')),
    'M_Numere_Grila': ('T_Numere_Grila', None, (.8, .8, .8), .65, 0, 0, dict(fel='masca')),
    'M_Banner_1': ('T_Banner_41', None, (.8, .8, .8), .55, 0, 0, dict(lumina_textura=3.0)),
    'M_Banner_2': ('T_Banner_43', None, (.8, .8, .8), .55, 0, 0, dict(lumina_textura=3.0)),
    'M_Banner_3': ('T_Banner_44', None, (.8, .8, .8), .55, 0, 0, dict(lumina_textura=3.0)),
    'M_Ecran_Sosire': ('T_Ecran_Sosire', None, (.2, .2, .2), .35, 0, 0, dict(lumina_textura=30.0)),
    'M_Lampa_LED': (None, None, (.02, .02, .02), .6, 0, 0, dict(lumina=(.97, .985, 1.0), niti=450.0)),
    'M_Tub_Vertical': (None, None, (.02, .02, .02), .6, 0, 0, dict(lumina=(.95, .98, 1.0), niti=320.0)),
    'M_LED_Rosu': (None, None, (.02, .0, .0), .6, 0, 0, dict(lumina=(1.0, .012, .005), niti=260.0)),
    'M_Urme_Cauciuc': ('T_Urme_Cauciuc', None, (.35, .35, .35), .85, 0, 0, dict(fel='urme', opacitate=.8)),
    'M_Sticla': (None, None, (.02, .024, .025), .06, 0, 0, dict(fel='sticla', opacitate=.05)),
}


class Oprit(Exception):
    pass


def _h():
    import vmax_hala
    return vmax_hala


# ---------------------------------------------------------------- materiale
def _textura(nume):
    toate = _textura.cache if _textura.cache is not None else _h()._active(RAD + '/Hala', unreal.Texture2D)
    _textura.cache = toate
    return _h()._gaseste(nume, toate)


_textura.cache = None


def _esantion(t):
    """Tipul de citire trebuie sa se potriveasca exact cu felul in care a fost importata textura."""
    c, T = t.get_editor_property('compression_settings'), unreal.MaterialSamplerType
    if c == unreal.TextureCompressionSettings.TC_NORMALMAP:
        return T.SAMPLERTYPE_NORMAL
    if c == unreal.TextureCompressionSettings.TC_MASKS:
        return T.SAMPLERTYPE_MASKS
    return T.SAMPLERTYPE_COLOR if t.get_editor_property('srgb') else T.SAMPLERTYPE_LINEAR_COLOR


class Graf:
    """Un material scris in cod; orice legatura gresita opreste totul, ca sa nu ramana un material stricat in nivel."""

    def __init__(s, nume, **proprietati):
        cale = MAT + '/' + nume
        if unreal.EditorAssetLibrary.does_asset_exist(cale):
            s.m = unreal.EditorAssetLibrary.load_asset(cale)
            MEL.delete_all_material_expressions(s.m)
        else:
            s.m = unreal.AssetToolsHelpers.get_asset_tools().create_asset(nume, MAT, unreal.Material, unreal.MaterialFactoryNew())
        if not s.m:
            raise Oprit('nu am putut crea materialul ' + nume)
        for k, v in proprietati.items():
            s.m.set_editor_property(k, v)
        s.n = 0

    def nod(s, fel, **p):
        s.n += 1
        e = MEL.create_material_expression(s.m, getattr(unreal, 'MaterialExpression' + fel), -1800 + (s.n % 8) * 220, (s.n // 8) * 220)
        for k, v in p.items():
            e.set_editor_property(k, v)
        return e

    def leaga(s, a, b, intrare):
        n, iesire = a if isinstance(a, tuple) else (a, '')
        if not MEL.connect_material_expressions(n, iesire, b, intrare):
            raise Oprit('legatura %s -> %s.%s' % (type(n).__name__, type(b).__name__, intrare))

    def op(s, fel, a, b):
        e = s.nod(fel)
        s.leaga(a, e, 'A')
        s.leaga(b, e, 'B')
        return e

    def ori(s, a, b):
        return s.op('Multiply', a, b)

    def mix(s, a, b, t):
        e = s.op('LinearInterpolate', a, b)
        s.leaga(t, e, 'Alpha')
        return e

    def nr(s, nume, v):
        return s.nod('ScalarParameter', parameter_name=nume, default_value=v)

    def cul(s, nume, c):
        return s.nod('VectorParameter', parameter_name=nume, default_value=unreal.LinearColor(c[0], c[1], c[2], 1.0))

    def ct(s, v):
        return s.nod('Constant', r=v)

    def tex(s, nume, t, uv):
        e = s.nod('TextureSampleParameter2D', parameter_name=nume, texture=t, sampler_type=_esantion(t))
        s.leaga(uv, e, 'UVs')
        return e

    def iesire(s, a, prop):
        n, o = a if isinstance(a, tuple) else (a, '')
        if not MEL.connect_material_property(n, o, getattr(unreal.MaterialProperty, prop)):
            raise Oprit('iesirea ' + prop)

    def gata(s):
        err = MEL.recompile_material(s.m)
        if err:
            raise Oprit('%s: %s' % (s.m.get_name(), '; '.join(str(x) for x in list(err)[:2])))
        unreal.EditorAssetLibrary.save_loaded_asset(s.m)
        return s.m


def _baza(nume, alb, normala, orm, variatie, **prop):
    g = Graf(nume, **prop)
    uv = g.nod('TextureCoordinate')
    uv_mic = g.ori(uv, g.ct(3.7))                               # aceeasi suprafata, mai de aproape: nu se mai vede neclar din cockpit
    c = g.tex('T_Culoare', alb, uv)
    baza = g.ori((c, 'RGB'), g.cul('Culoare', ALB))
    # detaliu fin
    d = g.tex('T_Detaliu', variatie, uv_mic)
    baza = g.ori(baza, g.mix(g.ct(1.0), g.ori((d, 'R'), g.ct(2.1)), g.nr('Detaliu', 0.0)))
    # pete mari, in coordonatele lumii: textura nu se mai vede repetata
    pl = g.nod('ComponentMask', r=True, g=True, b=False, a=False)
    g.leaga(g.nod('WorldPosition'), pl, '')
    v1 = g.tex('T_Variatie', variatie, g.ori(pl, g.ct(1.0 / 1130.0)))
    v2 = g.tex('T_Variatie', variatie, g.ori(pl, g.ct(1.0 / 4170.0)))
    pete = g.op('Multiply', g.op('Add', (v1, 'R'), (v2, 'R')), g.ct(1.06))
    baza = g.ori(baza, g.mix(g.ct(1.0), pete, g.nr('Variatie', 0.0)))
    g.iesire(baza, 'MP_BASE_COLOR')
    # rugozitate: textura are media 0.5, o aducem la valoarea materialului
    o = g.tex('T_ORM', orm, uv)
    rug = g.ori(g.nr('Rugozitate', 0.6), g.mix(g.ct(1.0), g.ori((o, 'G'), g.ct(2.0)), g.nr('Cu_ORM', 0.0)))
    sat = g.nod('Saturate')
    g.leaga(rug, sat, '')
    g.iesire(sat, 'MP_ROUGHNESS')
    g.iesire(g.nr('Metal', 0.0), 'MP_METALLIC')
    g.iesire(g.nr('Specular', 0.5), 'MP_SPECULAR')
    drept = g.nod('Constant3Vector', constant=unreal.LinearColor(0.0, 0.0, 1.0, 0.0))
    n = g.mix(drept, (g.tex('T_Normala', normala, uv), 'RGB'), g.nr('Normala', 0.0))
    g.iesire(n, 'MP_NORMAL')
    lum = g.op('Add', g.ori(g.cul('Lumina', ALB), g.nr('Niti', 0.0)), g.ori((c, 'RGB'), g.nr('Lumina_textura', 0.0)))
    g.iesire(lum, 'MP_EMISSIVE_COLOR')
    if prop.get('blend_mode') == unreal.BlendMode.BLEND_MASKED:
        g.iesire((c, 'A'), 'MP_OPACITY_MASK')
    return g.gata()


def _transparent(nume, alb, sticla):
    g = Graf(nume, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, two_sided=sticla,
             translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    c = g.tex('T_Culoare', alb, g.nod('TextureCoordinate'))
    g.iesire(g.ori((c, 'RGB'), g.cul('Culoare', ALB)), 'MP_BASE_COLOR')
    g.iesire(g.nr('Rugozitate', 0.5), 'MP_ROUGHNESS')
    g.iesire(g.nr('Specular', 0.5), 'MP_SPECULAR')
    op = g.nr('Opacitate', 0.1)
    if sticla:                                                    # privita din lateral oglindeste, din fata aproape nu se vede
        g.iesire(g.mix(op, g.ct(0.35), g.nod('Fresnel')), 'MP_OPACITY')
    else:
        g.iesire(g.ori((c, 'A'), op), 'MP_OPACITY')
    return g.gata()


def _instanta(nume, parinte):
    cale = MAT + '/' + nume
    if unreal.EditorAssetLibrary.does_asset_exist(cale):
        i = unreal.EditorAssetLibrary.load_asset(cale)
    else:
        i = unreal.AssetToolsHelpers.get_asset_tools().create_asset(nume, MAT, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    MEL.set_material_instance_parent(i, parinte)
    return i


def materiale():
    """Face materialele si le intoarce dupa nume. La orice problema ridica Oprit si nivelul ramane cu cele importate."""
    _textura.cache = None
    alb = unreal.EditorAssetLibrary.load_asset('/Engine/EngineResources/WhiteSquareTexture')
    nor, orm, var, urme = _textura('T_asphalt_Normal'), _textura('T_asphalt_ORM'), _textura('T_asphalt_Culoare'), _textura('T_Urme_Cauciuc')
    if not all((alb, nor, orm, var, urme)):
        raise Oprit('nu gasesc texturile importate (T_asphalt_...)')
    masca = unreal.BlendMode.BLEND_MASKED
    baze = {}
    for fel, f in (
        ('opac', lambda: _baza('VMAX_Baza', alb, nor, orm, var)),
        ('opac2', lambda: _baza('VMAX_Baza_Doua_Fete', alb, nor, orm, var, two_sided=True)),
        ('masca', lambda: _baza('VMAX_Baza_Masca', _textura('T_Logo_Pista') or alb, nor, orm, var, blend_mode=masca)),
        ('urme', lambda: _transparent('VMAX_Urme', urme, False)),
        ('sticla', lambda: _transparent('VMAX_Sticla', alb, True)),
    ):
        try:
            baze[fel] = f()
        except Exception as ex:                                   # restul merg mai departe; suprafetele astea raman cu materialul importat
            _h().atentie('materialul de tip "%s" nu a mers: %s' % (fel, str(ex).split('\n')[0]))
    if not baze:
        raise Oprit('niciun material de baza')
    gata = {}
    for nume, (tc, pbr, cul, rug, met, norm, x) in MATERIALE.items():
        fel = x.get('fel') or ('opac2' if x.get('doua_fete') else 'opac')
        if fel not in baze:
            continue
        i = _instanta(nume, baze[fel])
        t = _textura('T_%s_Culoare' % pbr if pbr else tc) if (pbr or tc) else None
        if (pbr or tc) and not t:
            _h().atentie('%s: lipseste textura, ramane materialul importat' % nume)
            continue
        k = 2.1 if pbr else 1.0                                   # texturile PBR au media 0.47, culoarea reala vine din tabel
        texturi = {'T_Culoare': t} if t else {}
        numere = {'Rugozitate': rug, 'Specular': x.get('specular', .5)}
        if fel in ('urme', 'sticla'):
            numere['Opacitate'] = x['opacitate']
        else:
            numere.update(Metal=met, Normala=norm if pbr else 0, Cu_ORM=1 if pbr else 0, Variatie=x.get('variatie', 0), Detaliu=x.get('detaliu', 0),
                          Niti=x.get('niti', 0), Lumina_textura=x.get('lumina_textura', 0))
            if pbr:
                for p, n in (('T_ORM', 'T_%s_ORM'), ('T_Normala', 'T_%s_Normal')):
                    if _textura(n % pbr):
                        texturi[p] = _textura(n % pbr)
        for p, v in texturi.items():
            MEL.set_material_instance_texture_parameter_value(i, p, v)
        for p, v in numere.items():
            MEL.set_material_instance_scalar_parameter_value(i, p, float(v))
        MEL.set_material_instance_vector_parameter_value(i, 'Culoare', unreal.LinearColor(cul[0] * k, cul[1] * k, cul[2] * k, 1.0))
        if 'lumina' in x:
            MEL.set_material_instance_vector_parameter_value(i, 'Lumina', unreal.LinearColor(*(x['lumina'] + (1.0,))))
        MEL.update_material_instance(i)
        unreal.EditorAssetLibrary.save_loaded_asset(i)
        gata[nume] = i
    return gata


def _pune_materiale(gata):
    n = 0
    for a in _h()._act().get_all_level_actors():
        if not isinstance(a, unreal.StaticMeshActor) or not str(a.get_folder_path()).startswith('VMAX/') or '/Karturi' in str(a.get_folder_path()):
            continue
        c = a.static_mesh_component
        for i in range(c.get_num_materials()):
            m = c.get_material(i)
            nume = m.get_name() if m else ''
            k = nume if nume in gata else next((x for x in sorted(gata, key=len, reverse=True) if nume.endswith(x) or nume.startswith(x + '_')), None)
            if k:
                c.set_material(i, gata[k])
                n += 1
        if a.get_actor_label().startswith('Lampa'):               # lumina vine din Rect Light; tubul doar se vede aprins
            _h().pune(c, affect_dynamic_indirect_lighting=False)
    return n


# ---------------------------------------------------------------- lumina si camera
def _lumini():
    n = 0
    for a in _h()._act().get_all_level_actors():
        if isinstance(a, unreal.RectLight) and str(a.get_folder_path()).startswith('VMAX/Lumina'):
            c = a.get_component_by_class(unreal.RectLightComponent)
            _h().pune(c, use_temperature=True, temperature=LUMINA_K, light_color=unreal.Color(r=255, g=255, b=255, a=255), specular_scale=0.6,
                      intensity=LUMENI_POD if a.get_actor_label().startswith('Lumina_Pod') else LUMENI_HALA)
            n += 1
    return n


def _camera(p):
    v = next((a for a in _h()._act().get_all_level_actors() if isinstance(a, unreal.PostProcessVolume) and str(a.get_folder_path()).startswith('VMAX')), None)
    if not v:
        v = _h()._act().spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0, 0, 0), _h().unghi(0))
        v.set_actor_label('Imagine (expunere, bloom)')
        v.set_folder_path('VMAX/Lumina')
    _h().pune(v, unbound=True)
    s = v.get_editor_property('settings')
    for k, x in dict(auto_exposure_method=unreal.AutoExposureMethod.AEM_HISTOGRAM, auto_exposure_min_brightness=EXPUNERE[0], auto_exposure_max_brightness=EXPUNERE[1],
                     auto_exposure_bias=0.0, auto_exposure_speed_up=3.0, auto_exposure_speed_down=2.0,
                     local_exposure_highlight_contrast_scale=0.75, local_exposure_shadow_contrast_scale=0.85,
                     white_temp=6500.0, bloom_intensity=0.3, vignette_intensity=0.2, film_grain_intensity=0.0, sharpen=0.6,
                     motion_blur_amount=p['blur'], motion_blur_max=1.5,
                     lumen_scene_lighting_quality=p['scena'], lumen_scene_detail=p['scena'], lumen_final_gather_quality=p['gi'], lumen_reflection_quality=p['reflexii'],
                     lumen_front_layer_translucency_reflections=p['reflexii'] > 1).items():
        _h().pune(s, **{'override_' + k: True, k: x})
    _h().pune(v, settings=s)


def _claritate(p):
    """Setarile de motor: acum, prin consola, si de fiecare data de aici inainte, prin DefaultEngine.ini."""
    cv = {'r.ScreenPercentage': p['ecran'], 'r.MaxAnisotropy': 16, 'r.Streaming.PoolSize': 4000, 'r.Tonemapper.Quality': 5,
          'r.TSR.History.ScreenPercentage': 200 if p['ecran'] >= 100 else 100}
    lume = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    for k, x in cv.items():
        unreal.SystemLibrary.execute_console_command(lume, '%s %s' % (k, x))
    ini = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_config_dir()), 'DefaultEngine.ini')
    try:
        with open(ini, encoding='utf-8-sig') as f:
            t = f.read()
        cap = '[SystemSettings]'
        if cap not in t:
            t = t.rstrip('\n') + '\n\n' + cap + '\n'
        for k, x in cv.items():
            linie = '%s=%s' % (k, x)
            t, gasit = re.subn(r'(?m)^%s=.*$' % re.escape(k), linie, t)
            if not gasit:
                t = t.replace(cap + '\n', cap + '\n' + linie + '\n', 1)
        with open(ini, 'w', encoding='utf-8') as f:
            f.write(t)
    except OSError as ex:
        _h().atentie('nu am putut scrie in DefaultEngine.ini: %s' % ex)


def aplica(profil='max'):
    p = PROFILE[profil]
    try:
        m = materiale()
        r = '%d materiale noi pe %d suprafete' % (len(m), _pune_materiale(m))
    except Exception as ex:
        _h().atentie('materialele noi nu s-au aplicat, raman cele importate (%s)' % str(ex).split('\n')[0])
        r = 'materialele importate'
    n = _lumini()
    _camera(p)
    _claritate(p)
    return '%s, %d lampi, rezolutie %d%%' % (r, n, p['ecran'])


def imagine(profil='max'):
    h = _h()
    del h.avertismente[:]
    if not any(str(a.get_folder_path()).startswith('VMAX/') for a in h._act().get_all_level_actors()):
        unreal.EditorDialog.show_message('VMAX Titan', 'Deschide intai nivelul VMAX_Titan (Content Drawer > VMAX > Harti).', unreal.AppMsgType.OK)
        return
    with unreal.ScopedSlowTask(1, 'VMAX: refac imaginea') as bara:
        bara.make_dialog(False)
        bara.enter_progress_frame(1, 'Materiale, lumina, claritate')
        r = aplica(profil)
        unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
    t = 'Imaginea e refacuta: %s.' % r
    if h.avertismente:
        t += '\n\n%d avertismente:\n- %s' % (len(h.avertismente), '\n- '.join(h.avertismente[:8]))
    t += '\n\nAsteapta sa se termine shaderele (dreapta jos), apoi apasa Play.'
    unreal.EditorDialog.show_message('VMAX Titan', t, unreal.AppMsgType.OK)
