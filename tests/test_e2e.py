"""Tests de bout en bout de Pupitre (Playwright, Chromium).

Lancement : python tests/test_e2e.py
Avant chaque scénario, on entre avec le compte de démonstration du profil concerné
(professeur, élève, parent ou direction), sauf pour les scénarios qui créent leurs propres comptes.
Chaque scénario est joué en desktop (1440x900) puis en mobile (390x844, tactile).
À chaque scénario : aucune erreur console et aucun débordement horizontal.
"""
import re
import sys
import time
from datetime import datetime
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
URL = (ROOT / "index.html").as_uri()
VIEWPORTS = {
    "desktop": dict(viewport={"width": 1440, "height": 900}),
    "mobile": dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2),
}


class Ctx:
    def __init__(self, page, mode):
        self.page = page
        self.mode = mode
        self.mobile = mode == "mobile"

    def click(self, locator):
        locator.scroll_into_view_if_needed()
        if self.mobile:
            locator.tap()
        else:
            locator.click()


def no_overflow(page):
    w = page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
    assert w[0] <= w[1], f"débordement horizontal : {w[0]} > {w[1]}"


# ---------------------------------------------------------------- scénarios

def t_load(c):
    p = c.page
    expect(p).to_have_title(re.compile("Pupitre"))
    expect(p.locator(".hero__title")).to_contain_text("Toute l'école")
    assert p.locator("#todayList li").count() >= 4
    p.locator("#kpis").scroll_into_view_if_needed()
    expect(p.locator(".count").first).to_have_text("642", timeout=4000)
    expect(p.locator(".count").nth(1)).to_have_text("96,4", timeout=4000)
    expect(p.locator("#gradesBody tr")).to_have_count(24)
    expect(p.locator("#rollGrid .pupil")).to_have_count(24)
    expect(p.locator("#userName")).to_have_text("Mme Karoui")
    expect(p.locator("#userRole")).to_have_text("Enseignant · Mathématiques, Physique-Chimie")


def t_overflow(c):
    p = c.page
    for y in range(0, p.evaluate("document.body.scrollHeight"), 700):
        p.evaluate(f"window.scrollTo(0,{y})")
        p.wait_for_timeout(30)
        no_overflow(p)


def t_theme(c):
    p = c.page
    html = p.locator("html")
    expect(html).to_have_attribute("data-theme", "light")
    c.click(p.locator("#themeToggle"))
    expect(html).to_have_attribute("data-theme", "dark")
    expect(p.locator("#themeToggle")).to_have_attribute("aria-pressed", "true")
    p.reload()
    expect(html).to_have_attribute("data-theme", "dark")
    c.click(p.locator("#themeToggle"))
    p.reload()
    expect(html).to_have_attribute("data-theme", "light")


def t_nav(c):
    p = c.page
    if c.mobile:
        nav = p.locator("#nav")
        expect(nav).not_to_be_visible()
        c.click(p.locator("#menuBtn"))
        expect(p.locator("#menuBtn")).to_have_attribute("aria-expanded", "true")
        expect(nav).to_be_visible()
        c.click(p.locator('#nav a[href="#devoirs"]'))
        expect(p.locator("#menuBtn")).to_have_attribute("aria-expanded", "false")
    else:
        p.locator('#nav a[href="#devoirs"]').click()
    p.wait_for_function("Math.abs(document.getElementById('devoirs').getBoundingClientRect().top - 86) < 40", timeout=5000)


def lesson_at(p, d, h):
    return p.locator(f'#grid .slot[data-d="{d}"][data-h="{h}"] .lesson')


def t_plan_move(c):
    p = c.page
    src = lesson_at(p, 0, 15)
    expect(src).to_contain_text("Arts")
    if c.mobile:
        c.click(src)
        expect(p.locator("#plannerHint")).to_contain_text("Arts sélectionné")
        c.click(p.locator('#dayTabs [data-day="2"]'))
        target = p.locator('#grid .slot[data-d="2"][data-h="14"] .slot__btn')
        expect(target).to_be_visible()
        c.click(target)
    else:
        src.scroll_into_view_if_needed()
        a = src.bounding_box()
        b = p.locator('#grid .slot[data-d="2"][data-h="14"]').bounding_box()
        p.mouse.move(a["x"] + 20, a["y"] + 20)
        p.mouse.down()
        p.mouse.move(a["x"] + 60, a["y"] + 40, steps=5)
        p.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2, steps=12)
        expect(p.locator('#grid .slot[data-d="2"][data-h="14"]')).to_have_class(re.compile("is-over"))
        p.mouse.up()
    expect(lesson_at(p, 2, 14)).to_contain_text("Arts")
    expect(lesson_at(p, 0, 15)).to_have_count(0)
    expect(p.locator("#modal")).to_be_hidden()
    expect(p.locator(".toast").last).to_contain_text("Arts déplacé")
    # échange de deux cours
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="0"]'))
        c.click(lesson_at(p, 0, 8))
        c.click(lesson_at(p, 0, 10))
    else:
        lesson_at(p, 0, 8).scroll_into_view_if_needed()
        a = lesson_at(p, 0, 8).bounding_box()
        b = lesson_at(p, 0, 10).bounding_box()
        p.mouse.move(a["x"] + 20, a["y"] + 20)
        p.mouse.down()
        p.mouse.move(b["x"] + 30, b["y"] + 30, steps=12)
        p.mouse.up()
    expect(lesson_at(p, 0, 8)).to_contain_text("Français")
    expect(lesson_at(p, 0, 10)).to_contain_text("Maths")
    expect(p.locator(".toast").last).to_contain_text("échangés")
    # sauvegarde
    p.reload()
    expect(lesson_at(p, 2, 14)).to_contain_text("Arts")
    expect(lesson_at(p, 0, 8)).to_contain_text("Français")


def t_plan_keyboard(c):
    p = c.page
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="1"]'))
    lesson = lesson_at(p, 1, 8)
    expect(lesson).to_contain_text("Physique")
    lesson.focus()
    p.keyboard.press("Enter")
    expect(lesson).to_have_attribute("aria-pressed", "true")
    p.keyboard.press("Escape")
    expect(p.locator("#plannerHint")).to_have_text("Aucun créneau sélectionné")
    lesson_at(p, 1, 8).focus()
    p.keyboard.press("Enter")
    p.locator('#grid .slot[data-d="1"][data-h="15"] .slot__btn').focus()
    p.keyboard.press("Enter")
    expect(lesson_at(p, 1, 15)).to_contain_text("Physique")


def t_plan_class_reset(c):
    p = c.page
    expect(p.locator("#loadTotal")).to_have_text("32")
    c.click(p.locator('.seg__btn[data-class="4A"]'))
    expect(p.locator('.seg__btn[data-class="4A"]')).to_have_attribute("aria-checked", "true")
    expect(p.locator("#loadTotal")).to_have_text("25")
    expect(p.locator('#loadList li[data-subject="math"]')).to_contain_text("4 h")
    c.click(p.locator('.seg__btn[data-class="3B"]'))
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="4"]'))
        expect(p.locator('#grid .slot[data-d="4"][data-h="8"]')).to_be_visible()
        expect(p.locator('#grid .slot[data-d="0"][data-h="8"]')).to_be_hidden()
    # déplacement puis réinitialisation
    day = "4" if c.mobile else None
    c.click(lesson_at(p, 4, 8))
    c.click(p.locator('#grid .slot[data-d="4"][data-h="15"] .slot__btn'))
    expect(lesson_at(p, 4, 15)).to_contain_text("Arabe")
    c.click(p.locator("#plannerReset"))
    expect(lesson_at(p, 4, 8)).to_contain_text("Arabe")
    expect(lesson_at(p, 4, 15)).to_have_count(0)
    assert day is None or day == "4"


def t_plan_add(c):
    p = c.page
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="2"]'))
    c.click(p.locator('#grid .slot[data-d="2"][data-h="15"] .slot__btn'))
    modal = p.locator("#modal")
    expect(modal).to_be_visible()
    expect(p.locator("#modalTitle")).to_have_text("Ajouter un créneau")
    c.click(p.locator('#lessonForm button[type="submit"]'))
    expect(p.locator("#edSubjectErr")).to_contain_text("Choisissez une matière")
    p.locator("#edSubject").select_option("art")
    c.click(p.locator('#lessonForm button[type="submit"]'))
    expect(modal).to_be_hidden()
    expect(lesson_at(p, 2, 15)).to_contain_text("Arts")
    expect(p.locator("#loadTotal")).to_have_text("33")


def t_plan_week(c):
    p = c.page
    expect(p.locator("#grid .grid__day")).to_have_count(6)
    expect(p.locator("#grid .grid__day").last).to_have_text("Samedi")
    times = p.locator("#grid .grid__time span").all_inner_texts()
    assert times[0] == "08:00" and times[-1] == "16:00" and len(times) == 9, times
    expect(p.locator("#grid .grid__time small").last).to_have_text("17:00")
    expect(p.locator("#grid .slot")).to_have_count(54)
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="5"]'))
        expect(p.locator('#grid .grid__day[data-day="5"]')).to_be_visible()
        expect(p.locator('#grid .grid__day[data-day="0"]')).to_be_hidden()
    expect(lesson_at(p, 5, 10)).to_contain_text("Maths")
    # la pause déjeuner est un créneau comme les autres : on la déplace
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="0"]'))
    pause = lesson_at(p, 0, 12)
    expect(pause).to_contain_text("Pause déjeuner")
    expect(pause).to_have_class(re.compile("lesson--pause"))
    c.click(pause)
    c.click(p.locator('#grid .slot[data-d="0"][data-h="16"] .slot__btn'))
    expect(lesson_at(p, 0, 16)).to_contain_text("Pause déjeuner")
    # un cours peut maintenant prendre la place de midi
    c.click(p.locator('#grid .slot[data-d="0"][data-h="12"] .slot__btn'))
    p.locator("#edSubject").select_option("math")
    c.click(p.locator('#lessonForm button[type="submit"]'))
    expect(lesson_at(p, 0, 12)).to_contain_text("Maths")
    expect(p.locator('#loadList li[data-subject="math"]')).to_contain_text("8 h")
    # samedi : ajout d'une pause dans un créneau libre
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="5"]'))
    c.click(p.locator('#grid .slot[data-d="5"][data-h="11"] .slot__btn'))
    p.locator("#edSubject").select_option("pause")
    c.click(p.locator('#lessonForm button[type="submit"]'))
    expect(lesson_at(p, 5, 11)).to_have_class(re.compile("lesson--pause"))


def t_plan_custom(c):
    p = c.page
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="2"]'))
    c.click(p.locator('#grid .slot[data-d="2"][data-h="14"] .slot__btn'))
    p.locator("#edSubject").select_option("__new")
    expect(p.locator("#edNew")).to_be_visible()
    c.click(p.locator('#lessonForm button[type="submit"]'))
    expect(p.locator("#edNewNameErr")).to_contain_text("Donnez un nom")
    p.locator("#edNewName").fill("mathematiques")
    c.click(p.locator('#lessonForm button[type="submit"]'))
    expect(p.locator("#edNewNameErr")).to_have_text("Cette matière existe déjà dans la liste.")
    p.locator("#edNewName").fill("Robotique")
    p.locator("#edNewShort").fill("Robot")
    p.locator("#edNote").fill("Club du mercredi : projet robot suiveur de ligne")
    expect(p.locator("#edNoteCount")).to_have_text("48")
    expect(p.locator("#edPreview strong")).to_have_text("Robot")
    p.locator("#edColor").evaluate("(el) => { el.value = '#0e7c66'; el.dispatchEvent(new Event('input', { bubbles: true })); }")
    expect(p.locator(".swatch--custom")).to_have_class(re.compile("is-on"))
    c.click(p.locator('#lessonForm button[type="submit"]'))
    expect(p.locator("#modal")).to_be_hidden()
    expect(p.locator(".toast").last).to_contain_text("ajoutée à la liste de tous les utilisateurs")
    card = lesson_at(p, 2, 14)
    expect(card).to_contain_text("Robot")
    expect(card).to_contain_text("projet robot")
    style = card.get_attribute("style")
    assert "#0e7c66" in style and "#ffffff" in style, style
    expect(p.locator("#loadList")).to_contain_text("Robotique")
    expect(p.locator("#loadTotal")).to_have_text("33")
    # la matière est maintenant dans la liste, avec sa couleur, pour un autre créneau
    c.click(p.locator('#grid .slot[data-d="2"][data-h="15"] .slot__btn'))
    opt = p.locator('#edSubject optgroup[label="Ajoutées par les utilisateurs"] option')
    expect(opt).to_have_count(1)
    expect(opt).to_contain_text("Robotique — Mme Karoui")
    p.locator("#edSubject").select_option(label="Robotique — Mme Karoui")
    expect(p.locator("#edPreview")).to_have_attribute("style", re.compile("#0e7c66"))
    c.click(p.locator('#lessonForm button[type="submit"]'))
    expect(lesson_at(p, 2, 15)).to_contain_text("Robot")
    expect(p.locator('#loadList')).to_contain_text("2 h")
    p.reload()
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="2"]'))
    expect(lesson_at(p, 2, 14)).to_contain_text("Robot")
    expect(lesson_at(p, 2, 14)).to_have_attribute("title", re.compile("robot suiveur"))


def signup(c, name, email, role, pw, subject=None, student=None, kids=(), subject2=None):
    p = c.page
    c.click(p.locator("#tabSignup"))
    p.locator("#suName").fill(name)
    p.locator("#suEmail").fill(email)
    p.locator("#suRole").select_option(role)
    if subject:
        p.locator("#suSubject").select_option(subject)
    if subject2:
        p.locator("#suSubject2").select_option(subject2)
    if student:
        p.locator("#suClass").select_option(student[0])
        p.locator("#suStudent").select_option(student[1])
    for cls, sid in kids:
        p.locator("#suKidClass").select_option(cls)
        p.locator("#suKid").select_option(sid)
        c.click(p.locator("#suKidAdd"))
    p.locator("#suPass").fill(pw)
    p.locator("#suPass2").fill(pw)
    c.click(p.locator('#signupForm button[type="submit"]'))


def logout(c):
    p = c.page
    p.locator("#userBtn").scroll_into_view_if_needed()
    c.click(p.locator("#userBtn"))
    c.click(p.locator("#logoutBtn"))
    expect(p.locator("#auth")).to_be_visible()


def demo(c, role):
    p = c.page
    c.click(p.locator(f'[data-demo="{role}"]'))
    expect(p.locator("main")).to_be_visible()
    p.evaluate("window.scrollTo(0, 0)")


def approve(c, email):
    p = c.page
    demo(c, "direction")
    c.click(p.locator(f'#pendingList [data-assign="{email}"]'))
    expect(p.locator("#modalTitle")).to_have_text("Attribuer un rôle")
    c.click(p.locator('#assignForm button[type="submit"]'))
    expect(p.locator("#modal")).to_be_hidden()
    expect(p.locator(".toast").last).to_contain_text("Compte validé")
    logout(c)


def signup_active(c, name, email, role, pw, **kw):
    signup(c, name, email, role, pw, **kw)
    expect(c.page.locator("#pendingPanel")).to_be_visible()
    c.click(c.page.locator("#pendingBack"))
    approve(c, email)
    login(c, email, pw)


def login(c, email, pw):
    p = c.page
    p.locator("#lgEmail").fill(email)
    p.locator("#lgPass").fill(pw)
    c.click(p.locator('#loginForm button[type="submit"]'))
    expect(p.locator("main")).to_be_visible()


def t_auth_gate(c):
    p = c.page
    expect(p.locator("#auth")).to_be_visible()
    expect(p.locator("main")).to_be_hidden()
    expect(p.locator(".topbar")).to_be_hidden()
    no_overflow(p)
    # erreurs de création de compte
    c.click(p.locator("#tabSignup"))
    expect(p.locator("#loginForm")).to_be_hidden()
    no_overflow(p)
    expect(p.locator("#tabSignup")).to_have_attribute("aria-selected", "true")
    c.click(p.locator('#signupForm button[type="submit"]'))
    for eid in ["suNameErr", "suEmailErr", "suRoleErr", "suPassErr", "suPass2Err"]:
        assert p.locator(f"#{eid}").inner_text().strip(), eid
    p.locator("#suPass").fill("abc")
    expect(p.locator("#suPassMeter")).to_have_attribute("data-level", "1")
    p.locator("#suPass").fill("Pupitre2026!")
    expect(p.locator("#suPassMeter")).to_have_attribute("data-level", "3")
    p.locator("#suPass2").fill("autre")
    c.click(p.locator('#signupForm button[type="submit"]'))
    expect(p.locator("#suPass2Err")).to_have_text("Les deux mots de passe sont différents.")
    expect(p.locator("main")).to_be_hidden()
    # profil enseignant : la matière est obligatoire
    p.locator("#suRole").select_option("Enseignant")
    c.click(p.locator('#signupForm button[type="submit"]'))
    expect(p.locator("#suSubjectErr")).to_contain_text("matière")
    p.locator("#suSubject").select_option("fr")
    p.locator("#suSubject2").select_option("fr")
    c.click(p.locator('#signupForm button[type="submit"]'))
    expect(p.locator("#suSubject2Err")).to_have_text("Choisissez deux matières différentes.")
    # création réussie : accès au site
    p.locator("#suName").fill("")
    signup(c, "Amel Riahi", "amel.riahi@exemple.tn", "Enseignant", "Classe2026", subject="fr", subject2="hg")
    # le compte reste en attente : pas d'accès avant validation par la direction
    expect(p.locator("#pendingPanel")).to_be_visible()
    expect(p.locator("#pendingRole")).to_have_text("Profil demandé : Professeur · Français et Histoire-Géo")
    expect(p.locator("main")).to_be_hidden()
    stored = p.evaluate("localStorage.getItem('pupitre-comptes')")
    assert "Classe2026" not in stored and "amel.riahi@exemple.tn" in stored and '"pending"' in stored
    c.click(p.locator("#pendingBack"))
    p.locator("#lgEmail").fill("amel.riahi@exemple.tn")
    p.locator("#lgPass").fill("Classe2026")
    c.click(p.locator('#loginForm button[type="submit"]'))
    expect(p.locator("#pendingTitle")).to_have_text("Compte en attente de validation")
    expect(p.locator("main")).to_be_hidden()
    c.click(p.locator("#pendingBack"))
    approve(c, "amel.riahi@exemple.tn")
    login(c, "amel.riahi@exemple.tn", "Classe2026")
    expect(p.locator("#auth")).to_be_hidden()
    expect(p.locator("#userAvatar")).to_have_text("AR")
    # session conservée après rechargement
    p.reload()
    expect(p.locator("main")).to_be_visible()
    # déconnexion puis mauvais mot de passe puis connexion
    logout(c)
    expect(p.locator("main")).to_be_hidden()
    p.locator("#lgEmail").fill("amel.riahi@exemple.tn")
    p.locator("#lgPass").fill("mauvais123")
    c.click(p.locator('#loginForm button[type="submit"]'))
    expect(p.locator("#loginErr")).to_have_text("E-mail ou mot de passe incorrect.")
    expect(p.locator("main")).to_be_hidden()
    c.click(p.locator('[data-toggle-pw="lgPass"]'))
    expect(p.locator("#lgPass")).to_have_attribute("type", "text")
    p.locator("#lgPass").fill("Classe2026")
    c.click(p.locator('#loginForm button[type="submit"]'))
    expect(p.locator("main")).to_be_visible()
    expect(p.locator("#userFull")).to_have_text("Amel Riahi")
    expect(p.locator("#userRole")).to_have_text("Enseignant · Français, Histoire-Géo")
    # même e-mail : refusé
    logout(c)
    signup(c, "Autre Personne", "amel.riahi@exemple.tn", "Parent", "Classe2026", kids=[("3B", "s1")])
    expect(p.locator("#suEmailErr")).to_have_text("Un compte existe déjà avec cet e-mail.")


def t_auth_session(c):
    p = c.page
    signup_active(c, "Karim Royer", "karim@exemple.tn", "Élève", "Robot2026", student=("3B", "s23"))
    expect(p.locator("#userRole")).to_have_text("Élève · 3e B")
    logout(c)
    p.locator("#lgEmail").fill("karim@exemple.tn")
    p.locator("#lgPass").fill("Robot2026")
    c.click(p.locator("#lgRemember"))
    c.click(p.locator('#loginForm button[type="submit"]'))
    expect(p.locator("main")).to_be_visible()
    assert p.evaluate("localStorage.getItem('pupitre-session')") is None
    assert p.evaluate("sessionStorage.getItem('pupitre-session')") is not None
    p.evaluate("sessionStorage.clear()")
    p.reload()
    expect(p.locator("#auth")).to_be_visible()
    # un élève déjà lié n'est plus proposé à un autre compte
    c.click(p.locator("#tabSignup"))
    p.locator("#suRole").select_option("Élève")
    expect(p.locator('#suStudent option[value="s23"]')).to_have_count(0)
    c.click(p.locator("#tabLogin"))
    # les comptes de démonstration entrent directement, un par profil
    for role, name in [("prof", "Mme Karoui"), ("eleve", "Yasmine Belhadj"), ("parent", "Sonia Belhadj"), ("direction", "M. Mabrouk")]:
        demo(c, role)
        expect(p.locator("#userFull")).to_have_text(name)
        logout(c)


def t_subject_shared(c):
    p = c.page
    # un premier utilisateur ajoute une matière
    signup_active(c, "Sonia Ben Amor", "sonia@exemple.tn", "Enseignant", "Atelier2026", subject="art")
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="2"]'))
    c.click(p.locator('#grid .slot[data-d="2"][data-h="13"] .slot__btn'))
    p.locator("#edSubject").select_option("__new")
    p.locator("#edNewName").fill("Théâtre")
    c.click(p.locator('.swatch[data-color="#e0472a"]'))
    c.click(p.locator('#lessonForm button[type="submit"]'))
    expect(lesson_at(p, 2, 13)).to_contain_text("Théâtre")
    # un second utilisateur la retrouve dans la liste (emploi du temps et devoirs)
    logout(c)
    signup_active(c, "Nour Bouaziz", "nour@exemple.tn", "Élève", "Lecture2026", student=("3B", "s8"))
    expect(p.locator("#userFull")).to_have_text("Nour Bouaziz")
    if c.mobile:
        c.click(p.locator('#dayTabs [data-day="2"]'))
    c.click(p.locator('#grid .slot[data-d="2"][data-h="14"] .slot__btn'))
    expect(p.locator('#edSubject option:has-text("Théâtre — Sonia Ben Amor")')).to_have_count(1)
    p.locator("#edSubject").select_option(label="Théâtre — Sonia Ben Amor")
    expect(p.locator("#edPreview")).to_have_attribute("style", re.compile("#e0472a"))
    p.keyboard.press("Escape")
    c.click(p.locator("#hwAddBtn"))
    expect(p.locator('#hwSubject option:has-text("Théâtre")')).to_have_count(1)
    p.locator("#hwTitle").fill("Apprendre la scène 2")
    p.locator("#hwSubject").select_option(label="Théâtre")
    p.locator("#hwDue").fill("2099-05-12")
    c.click(p.locator('#hwForm button[type="submit"]'))
    expect(p.locator('[data-list="todo"] .task').first).to_contain_text("Théâtre")
    expect(p.locator('#hwFilters')).to_contain_text("Théâtre")


def t_plan_edit_delete(c):
    p = c.page
    card = lesson_at(p, 0, 8)
    expect(p.locator("#plannerEdit")).to_be_hidden()
    c.click(card)
    expect(p.locator("#plannerEdit")).to_be_visible()
    c.click(p.locator("#plannerEdit"))
    expect(p.locator("#modalTitle")).to_have_text("Modifier le créneau")
    expect(p.locator("#edSubject")).to_have_value("math")
    p.locator("#edName").fill("Maths renforcées")
    c.click(p.locator('.swatch[data-color="#e0472a"]'))
    expect(p.locator('.swatch[data-color="#e0472a"]')).to_have_attribute("aria-checked", "true")
    c.click(p.locator('#lessonForm button[type="submit"]'))
    expect(lesson_at(p, 0, 8)).to_contain_text("Maths renforcées")
    assert "#e0472a" in lesson_at(p, 0, 8).get_attribute("style")
    expect(p.locator("#loadList")).to_contain_text("Maths renforcées")
    # suppression depuis la barre d'outils
    c.click(lesson_at(p, 0, 8))
    c.click(p.locator("#plannerDelete"))
    expect(lesson_at(p, 0, 8)).to_have_count(0)
    expect(p.locator("#loadTotal")).to_have_text("31")
    # suppression depuis la fenêtre, puis au clavier
    if c.mobile:
        c.click(lesson_at(p, 0, 9))
        c.click(p.locator("#plannerEdit"))
    else:
        lesson_at(p, 0, 9).dblclick()
    c.click(p.locator("#edDelete"))
    expect(p.locator("#modal")).to_be_hidden()
    expect(lesson_at(p, 0, 9)).to_have_count(0)
    lesson_at(p, 0, 10).focus()
    p.keyboard.press("Enter")
    p.keyboard.press("Delete")
    expect(lesson_at(p, 0, 10)).to_have_count(0)
    expect(p.locator("#loadTotal")).to_have_text("29")


def t_notes_search(c):
    p = c.page
    s = p.locator("#studentSearch")
    s.scroll_into_view_if_needed()
    s.fill("ines")
    expect(p.locator("#gradesBody tr")).to_have_count(1)
    expect(p.locator("#gradesBody mark")).to_have_text("Inès")
    expect(p.locator("#studentCount")).to_have_text("1 élève sur 24")
    p.locator("#studentSearch").fill("zzz")
    expect(p.locator("#gradesEmpty")).to_be_visible()
    c.click(p.locator("#gradesReset"))
    expect(p.locator("#gradesBody tr")).to_have_count(24)
    expect(p.locator("#studentSearch")).to_have_value("")


def avgs(p):
    return [float(t.replace(",", ".")) for t in p.locator("#gradesBody .avg").all_inner_texts()]


def t_notes_filter(c):
    p = c.page
    c.click(p.locator('.table-tools .chip[data-filter="top"]'))
    a = avgs(p)
    assert a and all(x >= 15 for x in a), a
    c.click(p.locator('.table-tools .chip[data-filter="help"]'))
    a = avgs(p)
    assert a and all(x < 10 for x in a), a
    expect(p.locator('.table-tools .chip[data-filter="help"]')).to_have_attribute("aria-pressed", "true")
    p.locator("#studentSearch").fill("Yasmine")
    expect(p.locator("#gradesEmpty")).to_be_visible()
    c.click(p.locator("#gradesReset"))
    expect(p.locator("#gradesBody tr")).to_have_count(24)
    # autre classe
    c.click(p.locator('[data-sclass="5C"]'))
    expect(p.locator("#gradesBody tr")).to_have_count(20)
    expect(p.locator("#classAvg")).to_contain_text("5e C")


def t_notes_sort(c):
    p = c.page
    c.click(p.locator('[data-sort="avg"]'))
    a = avgs(p)
    assert a == sorted(a, reverse=True), a
    expect(p.locator('th:has([data-sort="avg"])')).to_have_attribute("aria-sort", "descending")
    c.click(p.locator('[data-sort="avg"]'))
    a = avgs(p)
    assert a == sorted(a), a
    c.click(p.locator('[data-sort="name"]'))
    expect(p.locator("#gradesBody tr").first).to_contain_text("Sarra Ayari")


def t_teacher_grades(c):
    p = c.page
    row = p.locator('#gradesBody tr[data-student="s13"]')
    row.scroll_into_view_if_needed()
    before = row.locator(".avg").inner_text()
    cell = row.locator('[data-eval="e3Bmath0"]')
    c.click(cell)
    inp = row.locator(".grade-input")
    expect(inp).to_be_focused()
    inp.fill("25")
    inp.press("Enter")
    expect(inp).to_have_class(re.compile("is-invalid"))
    expect(p.locator(".toast.is-warn").last).to_contain_text("Note invalide")
    inp.fill("19,5")
    inp.press("Enter")
    expect(row.locator('[data-eval="e3Bmath0"]')).to_have_text("19,5")
    assert row.locator(".avg").inner_text() != before
    expect(p.locator(".toast").last).to_contain_text("Note enregistrée")
    # absence
    c.click(row.locator('[data-eval="e3Bmath1"]'))
    row.locator(".grade-input").fill("abs")
    row.locator(".grade-input").press("Enter")
    expect(row.locator('[data-eval="e3Bmath1"]')).to_have_text("abs")
    expect(row.locator(".avg")).to_have_text("19,50")
    # annulation par Échap
    c.click(row.locator('[data-eval="e3Bmath0"]'))
    row.locator(".grade-input").fill("3")
    row.locator(".grade-input").press("Escape")
    expect(row.locator('[data-eval="e3Bmath0"]')).to_have_text("19,5")
    p.reload()
    expect(p.locator('#gradesBody tr[data-student="s13"] [data-eval="e3Bmath0"]')).to_have_text("19,5")


def t_teacher_call(c):
    p = c.page
    c.click(p.locator('[data-tclass="4A"]'))
    expect(p.locator("#notesView .empty-card")).to_contain_text("Aucun élève dans votre liste")
    c.click(p.locator("[data-call-empty]"))
    expect(p.locator("#modalTitle")).to_have_text("Appeler des élèves")
    expect(p.locator('input[name="call"]')).to_have_count(20)
    c.click(p.locator("#callAll"))
    p.locator('input[name="call"][value="a3"]').uncheck()
    expect(p.locator("#callAll")).not_to_be_checked()
    c.click(p.locator('#callForm button[type="submit"]'))
    expect(p.locator("#gradesBody tr")).to_have_count(19)
    expect(p.locator("#groupCount")).to_have_text("19 élèves dans ma liste")
    c.click(p.locator('[data-unlist="a0"]'))
    expect(p.locator("#gradesBody tr")).to_have_count(18)
    expect(p.locator('#gradesBody tr[data-student="a0"]')).to_have_count(0)
    p.reload()
    c.click(p.locator('[data-tclass="4A"]'))
    expect(p.locator("#gradesBody tr")).to_have_count(18)


def t_bilan(c):
    p = c.page
    btn = p.locator('[data-bilan="s0"]').first
    c.click(btn)
    modal = p.locator("#modal")
    expect(modal).to_be_visible()
    expect(p.locator("#modalTitle")).to_have_text("Yasmine Belhadj")
    expect(p.locator(".bilan__table tbody tr")).to_have_count(7)
    expect(p.locator("#bilan")).to_contain_text("Prochains examens")
    expect(p.locator("#bilan")).to_contain_text("Appréciation générale")
    p.wait_for_function("!!document.activeElement.closest('.modal__dialog')")
    for _ in range(4):
        p.keyboard.press("Tab")
        assert p.evaluate("!!document.activeElement.closest('.modal__dialog')")
    p.keyboard.press("Escape")
    expect(modal).to_be_hidden()
    expect(btn).to_be_focused()


def t_shortcut(c):
    p = c.page
    if not c.mobile:
        p.locator("body").click(position={"x": 5, "y": 300})
    p.keyboard.press("/")
    expect(p.locator("#studentSearch")).to_be_focused()


def t_roll(c):
    p = c.page
    pupil = p.locator('[data-pupil="s4"]')
    c.click(pupil)
    expect(pupil).to_have_attribute("data-state", "a")
    expect(p.locator("#cntA")).to_have_text("1")
    c.click(pupil)
    expect(pupil).to_have_attribute("data-state", "l")
    expect(p.locator("#cntL")).to_have_text("1")
    c.click(p.locator('[data-pupil="s9"]'))
    expect(p.locator("#cntP")).to_have_text("22")
    expect(p.locator("#rollRate")).to_have_text("96")
    dash = p.evaluate("getComputedStyle(document.querySelector('.donut__seg--a')).strokeDasharray")
    assert not dash.startswith("0"), dash
    c.click(p.locator("#rollSubmit"))
    expect(p.locator("#rollStatus")).to_contain_text("Envoyé à la direction")
    expect(p.locator("#rollSubmit")).to_have_text("Modifier l'appel")
    c.click(pupil)
    expect(pupil).to_have_attribute("data-state", "l")
    expect(p.locator(".toast.is-warn").last).to_contain_text("Appel validé")
    p.reload()
    expect(p.locator("#rollSubmit")).to_have_text("Modifier l'appel")
    expect(p.locator('[data-pupil="s9"]')).to_have_attribute("data-state", "a")
    c.click(p.locator("#rollSubmit"))
    c.click(p.locator("#rollAll"))
    expect(p.locator("#cntP")).to_have_text("24")
    c.click(p.locator("#rollSubmit"))
    expect(p.locator("#rollStatus")).to_contain_text("Envoyé")


def t_roll_flow(c):
    p = c.page
    # un parent d'Inès (3e B) et un parent de Sami
    signup_active(c, "Rim Mansour", "rim@exemple.tn", "Parent", "Famille2026", kids=[("3B", "s4")])
    expect(p.locator("#userRole")).to_have_text("Parent de Inès")
    logout(c)
    demo(c, "direction")
    logout(c)
    # le professeur fait l'appel : Inès absente
    demo(c, "prof")
    c.click(p.locator('[data-pupil="s4"]'))
    c.click(p.locator("#rollSubmit"))
    expect(p.locator("#rollStatus")).to_contain_text("la direction et 1 parent")
    logout(c)
    # le parent est prévenu et ne voit que son enfant
    login(c, "rim@exemple.tn", "Famille2026")
    expect(p.locator("#bellCount")).to_be_visible()
    c.click(p.locator("#bellBtn"))
    expect(p.locator("#bellList")).to_contain_text("Inès : absent")
    p.keyboard.press("Escape")
    expect(p.locator("#famSessions .session").first).to_contain_text("Absent")
    expect(p.locator("#notesView")).to_contain_text("Inès Mansour")
    expect(p.locator("#notesView")).not_to_contain_text("Yasmine")
    expect(p.locator("#rollView")).not_to_contain_text("Yasmine")
    logout(c)
    # la direction reçoit toute la classe
    demo(c, "direction")
    c.click(p.locator("#bellBtn"))
    expect(p.locator("#bellList")).to_contain_text("Appel 3e B · Maths : 1 absent")
    expect(p.locator("#bellList")).to_contain_text("Inès Mansour")
    c.click(p.locator("#bellReadAll"))
    expect(p.locator("#bellCount")).to_be_hidden()
    p.keyboard.press("Escape")
    expect(p.locator("#sessions .session").first).to_contain_text("Inès Mansour")


def t_student_view(c):
    p = c.page
    expect(p.locator("#notesView")).to_contain_text("Yasmine Belhadj")
    expect(p.locator("#notesView #gradesBody")).to_have_count(0)
    expect(p.locator("#notesView")).not_to_contain_text("Sarra Ayari")
    expect(p.locator("#notesView .subj")).to_have_count(7)
    expect(p.locator("#myAvg")).to_have_text(re.compile(r"^\d+,\d\d$"))
    expect(p.locator("#rollView")).to_contain_text("Taux de présence")
    expect(p.locator("#hwBlock")).to_be_visible()
    c.click(p.locator('#notesView [data-bilan="s0"]'))
    expect(p.locator("#modalTitle")).to_have_text("Yasmine Belhadj")
    c.click(p.locator(".modal__close"))


def t_parent_kids(c):
    p = c.page
    expect(p.locator("#notesView .kid")).to_have_count(2)
    expect(p.locator("#notesView")).to_contain_text("Yasmine Belhadj")
    c.click(p.locator('#notesView [data-kid="c3"]'))
    expect(p.locator("#notesView .report__id")).to_contain_text("Adam Belhadj")
    expect(p.locator("#notesView .report__id")).to_contain_text("5e C")
    expect(p.locator("#rollView")).to_contain_text("Présence de Adam")
    expect(p.locator('#examsView [data-kid="c3"]')).to_have_attribute("aria-selected", "true")
    expect(p.locator("#hwBlock")).to_be_hidden()
    c.click(p.locator('#rollView [data-bilan="c3"]'))
    expect(p.locator("#modalTitle")).to_have_text("Adam Belhadj")


def t_exams_student(c):
    p = c.page
    up = p.locator('#examList .exam[data-status="upcoming"]').first
    expect(up).to_contain_text("Cours au programme")
    expect(up).to_contain_text("Théorème de Thalès")
    expect(up).to_contain_text("Calculatrice autorisée")
    link = up.locator(".file-link")
    expect(link).to_have_attribute("download", re.compile(r"Sujet-2025-Maths\.txt"))
    graded = p.locator('#examList .exam[data-status="graded"]')
    assert graded.count() >= 10
    expect(graded.first.locator(".exam__grade")).to_have_text(re.compile(r"\d+,\d/20"))
    expect(p.locator('#examList .exam[data-status="pending"]')).to_have_count(1)
    c.click(p.locator('[data-xf="upcoming"]'))
    expect(p.locator("#examList .exam")).to_have_count(4)
    c.click(p.locator('[data-xf="absent"]'))
    n = p.locator('[data-xf="absent"] .chip__n').inner_text()
    if n == "0":
        expect(p.locator("#examsView .empty-card")).to_be_visible()


def t_exam_teacher(c):
    p = c.page
    c.click(p.locator("#newExam"))
    expect(p.locator("#modalTitle")).to_have_text("Programmer un examen")
    p.locator("#exTitle").fill("")
    c.click(p.locator('#examForm button[type="submit"]'))
    expect(p.locator("#exTitleErr")).to_contain_text("intitulé")
    expect(p.locator("#exDateErr")).to_have_text("Choisissez une date.")
    expect(p.locator("#exLessonsErr")).to_contain_text("cours au programme")
    p.locator("#exTitle").fill("Devoir de contrôle n°3")
    p.locator("#exDate").fill("2099-05-10")
    c.click(p.locator('#examForm button[type="submit"]'))
    expect(p.locator("#exDateErr")).to_have_text("Pas d'examen le dimanche.")
    p.locator("#exDate").fill("2099-05-12")
    p.locator("#exTime").fill("09:00")
    p.locator("#exLessons").fill("Chapitre 5 : statistiques ; exercices 1 à 9 p. 110")
    p.locator("#exNote").fill("Apporter la calculatrice")
    p.locator("#exFile").set_input_files({"name": "sujet-2025.txt", "mimeType": "text/plain", "buffer": "Exercice 1".encode()})
    expect(p.locator("#exFileName")).to_contain_text("sujet-2025.txt")
    c.click(p.locator('#examForm button[type="submit"]'))
    expect(p.locator("#modal")).to_be_hidden()
    card = p.locator("#examList .exam").first
    expect(card).to_contain_text("Devoir de contrôle n°3")
    expect(card).to_contain_text("Chapitre 5 : statistiques")
    expect(card.locator(".file-link")).to_have_text("sujet-2025.txt")
    # saisie des résultats d'un examen passé
    c.click(p.locator('[data-xres="e3Bmath1"]'))
    expect(p.locator(".res")).to_have_count(24)
    p.locator("#rv_s0").fill("30")
    c.click(p.locator('#resForm button[type="submit"]'))
    expect(p.locator("#resErr")).to_contain_text("invalides")
    p.locator("#rv_s0").fill("17,5")
    p.locator("#rc_s0").fill("Très bon schéma, loi des mailles maîtrisée.")
    p.locator("#rs_s1").select_option("absent")
    expect(p.locator("#rv_s1")).to_be_disabled()
    c.click(p.locator('#resForm button[type="submit"]'))
    expect(p.locator(".toast").last).to_contain_text("1 note publiée")


def t_exam_flow(c):
    p = c.page
    demo(c, "eleve")
    logout(c)
    demo(c, "parent")
    logout(c)
    demo(c, "prof")
    c.click(p.locator("#newExam"))
    p.locator("#exClass").select_option("3B")
    p.locator("#exTitle").fill("Test : statistiques")
    p.locator("#exDate").fill("2099-05-12")
    p.locator("#exLessons").fill("Moyenne et médiane")
    c.click(p.locator('#examForm button[type="submit"]'))
    expect(p.locator("#modal")).to_be_hidden()
    logout(c)
    demo(c, "direction")
    logout(c)
    # la physique n'est pas sa matière : on publie via les données de la prof de maths (notes saisies)
    demo(c, "prof")
    row = p.locator('#gradesBody tr[data-student="s0"]')
    row.scroll_into_view_if_needed()
    c.click(row.locator('[data-eval="e3Bmath1"]'))
    row.locator(".grade-input").fill("18")
    row.locator(".grade-input").press("Enter")
    logout(c)
    demo(c, "eleve")
    c.click(p.locator("#bellBtn"))
    expect(p.locator("#bellList")).to_contain_text("Nouvel examen : Test : statistiques")
    expect(p.locator("#bellList")).to_contain_text("Nouvelle note publiée")
    p.keyboard.press("Escape")
    c.click(p.locator('[data-xf="upcoming"]'))
    expect(p.locator("#examList")).to_contain_text("Test : statistiques")
    logout(c)
    demo(c, "parent")
    c.click(p.locator("#bellBtn"))
    expect(p.locator("#bellList")).to_contain_text("Nouvel examen pour Yasmine")
    expect(p.locator("#bellList")).to_contain_text("Nouvelle note pour Yasmine")
    expect(p.locator("#bellList")).not_to_contain_text("Adam :")


def t_staff_exams(c):
    p = c.page
    expect(p.locator("#upcomingAll .session")).to_have_count(8)
    pods = p.locator("#podiums .podium")
    expect(pods).to_have_count(7)
    expect(pods.first.locator("li")).to_have_count(3)
    vals = [float(x.replace(",", ".")) for x in pods.first.locator(".avg").all_inner_texts()]
    assert vals == sorted(vals, reverse=True), vals
    first3b = pods.first.inner_text()
    c.click(p.locator('[data-pclass="4A"]'))
    assert p.locator("#podiums .podium").first.inner_text() != first3b
    expect(p.locator("#hwBlock")).to_be_hidden()


def t_accounts(c):
    p = c.page
    signup(c, "Hela Gharbi", "hela@exemple.tn", "Élève", "Hela2026x", student=("4A", "a2"))
    c.click(p.locator("#pendingBack"))
    signup(c, "Faux Compte", "faux@exemple.tn", "Direction", "Faux2026x")
    c.click(p.locator("#pendingBack"))
    demo(c, "direction")
    expect(p.locator("#comptes")).to_be_visible()
    expect(p.locator("#navBadge")).to_have_text("2")
    expect(p.locator("#accPendingCount")).to_have_text("2")
    item = p.locator('#pendingList .acc[data-acc="hela@exemple.tn"]')
    expect(item).to_contain_text("Demandé : Élève · Hugo Jaziri (4e A)")
    # la direction change le rôle demandé : Hela devient parent de Hugo
    c.click(item.locator("[data-assign]"))
    p.locator("#roRole").select_option("Parent")
    c.click(p.locator('#assignForm button[type="submit"]'))
    expect(p.locator("#roKidErr")).to_have_text("Ajoutez au moins un enfant.")
    p.locator("#roKidClass").select_option("4A")
    p.locator("#roKid").select_option("a2")
    c.click(p.locator("#roKidAdd"))
    c.click(p.locator('#assignForm button[type="submit"]'))
    expect(p.locator(".toast").last).to_contain_text("Compte validé : Hela Gharbi · Parent de Hugo Jaziri")
    expect(p.locator('#activeList .acc[data-acc="hela@exemple.tn"]')).to_contain_text("Parent de Hugo Jaziri")
    # refus d'une demande
    c.click(p.locator('#pendingList [data-refuse="faux@exemple.tn"]'))
    expect(p.locator("#pendingEmpty")).to_be_visible()
    expect(p.locator("#navBadge")).to_be_hidden()
    expect(p.locator("#refusedList")).to_contain_text("Faux Compte")
    # on ne peut pas modifier son propre rôle
    expect(p.locator('#activeList .acc[data-acc="direction@pupitre.test"] [data-assign]')).to_have_count(0)
    logout(c)
    p.locator("#lgEmail").fill("faux@exemple.tn")
    p.locator("#lgPass").fill("Faux2026x")
    c.click(p.locator('#loginForm button[type="submit"]'))
    expect(p.locator("#pendingTitle")).to_have_text("Demande refusée")
    c.click(p.locator("#pendingBack"))
    login(c, "hela@exemple.tn", "Hela2026x")
    expect(p.locator("#userRole")).to_have_text("Parent de Hugo")
    expect(p.locator("#comptes")).to_be_hidden()
    c.click(p.locator("#bellBtn"))
    expect(p.locator("#bellList")).to_contain_text("Votre compte est validé")


def t_two_subjects(c):
    p = c.page
    seg = p.locator("#notesView .seg--subj")
    expect(seg.locator("[data-tsubj]")).to_have_count(2)
    expect(p.locator("#notesView .chart-card h3").first).to_contain_text("Mathématiques")
    c.click(p.locator('#notesView [data-tsubj="phy"]'))
    expect(p.locator("#notesView .chart-card h3").first).to_contain_text("Physique-Chimie")
    expect(p.locator('#gradesBody [data-eval="w3B"]')).to_have_count(24)
    # la même matière est choisie dans l'appel et les examens
    expect(p.locator('#rollView [data-tsubj="phy"]')).to_have_attribute("aria-checked", "true")
    expect(p.locator("#rollView .roll__course")).to_contain_text("Physique-Chimie")
    expect(p.locator('#examsView [data-tsubj="phy"]')).to_have_attribute("aria-checked", "true")
    expect(p.locator('#examList [data-xres="w3B"]')).to_have_count(1)
    expect(p.locator('#examList [data-xres="e3Bmath1"]')).to_have_count(0)
    # saisie d'une note de physique
    row = p.locator('#gradesBody tr[data-student="s2"]')
    row.scroll_into_view_if_needed()
    c.click(row.locator('[data-eval="w3B"]'))
    row.locator(".grade-input").fill("16")
    row.locator(".grade-input").press("Enter")
    expect(row.locator('[data-eval="w3B"]')).to_have_text("16,0")
    # programmer un examen dans la deuxième matière depuis la matière 1
    c.click(p.locator('#examsView [data-tsubj="math"]'))
    c.click(p.locator("#newExam"))
    p.locator("#exSubject").select_option("phy")
    p.locator("#exTitle").fill("Test : la lumière")
    p.locator("#exDate").fill("2099-05-12")
    p.locator("#exLessons").fill("Propagation de la lumière")
    c.click(p.locator('#examForm button[type="submit"]'))
    expect(p.locator('#examsView [data-tsubj="phy"]')).to_have_attribute("aria-checked", "true")
    expect(p.locator("#examList .exam").first).to_contain_text("Test : la lumière")
    # la direction attribue deux matières à un professeur
    logout(c)
    signup(c, "Walid Ferchichi", "walid@exemple.tn", "Enseignant", "Walid2026x", subject="svt")
    c.click(p.locator("#pendingBack"))
    demo(c, "direction")
    c.click(p.locator('#pendingList [data-assign="walid@exemple.tn"]'))
    expect(p.locator("#roSubject")).to_have_value("svt")
    p.locator("#roSubject2").select_option("phy")
    c.click(p.locator('#assignForm button[type="submit"]'))
    expect(p.locator('#activeList .acc[data-acc="walid@exemple.tn"]')).to_contain_text("Professeur · Sciences de la vie et Physique-Chimie")


def t_bilans_sent(c):
    p = c.page
    demo(c, "parent")
    logout(c)
    demo(c, "direction")
    c.click(p.locator("#sendBilans"))
    expect(p.locator(".toast").last).to_contain_text("Bilans envoyés")
    logout(c)
    demo(c, "parent")
    c.click(p.locator("#bellBtn"))
    item = p.locator("#bellList .notif", has_text="Bilan de Adam disponible")
    expect(item).to_have_count(1)
    c.click(item)
    expect(p.locator("#modalTitle")).to_have_text("Adam Belhadj")


def t_hw_move(c):
    p = c.page
    todo = p.locator('[data-list="todo"] .task')
    expect(todo).to_have_count(4)
    card = p.locator('.task[data-task="t1"]')
    if c.mobile:
        c.click(card.locator(".move-btn"))
        expect(card.locator(".move-menu")).to_be_visible()
        c.click(card.locator('[data-to="doing"]'))
    else:
        card.scroll_into_view_if_needed()
        a = card.locator(".task__title").bounding_box()
        b = p.locator('[data-col="doing"]').bounding_box()
        p.mouse.move(a["x"] + 10, a["y"] + 5)
        p.mouse.down()
        p.mouse.move(a["x"] + 50, a["y"] + 30, steps=5)
        p.mouse.move(b["x"] + b["width"] / 2, b["y"] + 120, steps=14)
        expect(p.locator('[data-col="doing"]')).to_have_class(re.compile("is-over"))
        p.mouse.up()
    expect(p.locator('[data-list="doing"] .task[data-task="t1"]')).to_have_count(1)
    expect(p.locator('[data-count="todo"]')).to_have_text("3")
    expect(p.locator('[data-count="doing"]')).to_have_text("3")
    # menu Déplacer (souris, toucher ou clavier)
    card = p.locator('.task[data-task="t2"]')
    c.click(card.locator(".move-btn"))
    expect(card.locator(".move-btn")).to_have_attribute("aria-expanded", "true")
    expect(card.locator('[data-to="doing"]')).to_be_focused()
    p.keyboard.press("ArrowDown")
    expect(card.locator('[data-to="done"]')).to_be_focused()
    p.keyboard.press("Enter")
    expect(p.locator('[data-list="done"] .task[data-task="t2"]')).to_have_count(1)
    expect(p.locator('[data-count="done"]')).to_have_text("3")
    p.reload()
    expect(p.locator('[data-list="done"] .task[data-task="t2"]')).to_have_count(1)
    expect(p.locator('[data-list="doing"] .task[data-task="t1"]')).to_have_count(1)


def t_hw_filter(c):
    p = c.page
    c.click(p.locator('#hwFilters [data-hw="math"]'))
    expect(p.locator("#board .task")).to_have_count(2)
    expect(p.locator('#hwFilters [data-hw="math"]')).to_have_attribute("aria-pressed", "true")
    expect(p.locator('[data-list="doing"] .col__empty')).to_have_count(1)
    c.click(p.locator('#hwFilters [data-hw="all"]'))
    expect(p.locator("#board .task")).to_have_count(8)


def t_hw_add(c):
    p = c.page
    c.click(p.locator("#hwAddBtn"))
    expect(p.locator("#modalTitle")).to_have_text("Nouveau devoir")
    c.click(p.locator('#hwForm button[type="submit"]'))
    expect(p.locator("#hwTitleErr")).to_have_text("Au moins 4 caractères.")
    expect(p.locator("#hwSubjectErr")).to_have_text("Choisissez une matière.")
    expect(p.locator("#hwDueErr")).to_have_text("Choisissez une date.")
    p.locator("#hwTitle").fill("Exposé sur les volcans")
    p.locator("#hwSubject").select_option("svt")
    p.locator("#hwDue").fill("2020-01-01")
    c.click(p.locator('#hwForm button[type="submit"]'))
    expect(p.locator("#hwDueErr")).to_have_text("La date ne peut pas être passée.")
    p.locator("#hwDue").fill("2099-05-12")
    c.click(p.locator('#hwForm button[type="submit"]'))
    expect(p.locator("#modal")).to_be_hidden()
    expect(p.locator('[data-list="todo"] .task').first).to_contain_text("Exposé sur les volcans")
    expect(p.locator('[data-count="todo"]')).to_have_text("5")
    p.reload()
    expect(p.locator('[data-list="todo"] .task').first).to_contain_text("Exposé sur les volcans")


def t_form_errors(c):
    p = c.page
    btn = p.locator('#insForm button[type="submit"]')
    c.click(btn)
    for eid in ["eStudent", "eBirth", "eLevel", "eParent", "eEmail", "ePhone", "eConsent"]:
        assert p.locator(f"#{eid}").inner_text().strip(), eid
    expect(p.locator("#fStudent")).to_be_focused()
    p.locator("#fEmail").fill("parent@mail")
    p.locator("#fEmail").blur()
    expect(p.locator("#eEmail")).to_have_text("Adresse e-mail invalide.")
    p.locator("#fPhone").fill("12 34")
    p.locator("#fPhone").blur()
    expect(p.locator("#ePhone")).to_have_text("Le numéro doit compter 8 chiffres.")
    p.locator("#fBirth").fill("2022-03-01")
    p.locator("#fBirth").blur()
    expect(p.locator("#eBirth")).to_contain_text("entre 10 et 17 ans")
    p.locator("#fEmail").fill("famille.amri@exemple.tn")
    expect(p.locator("#eEmail")).to_have_text("")
    expect(p.locator("#fEmail")).to_have_attribute("aria-invalid", "false")


def t_form_ok(c):
    p = c.page
    year = datetime.now().year - 13
    p.locator("#fStudent").fill("Lina Amri")
    p.locator("#fBirth").fill(f"{year}-04-18")
    p.locator("#fLevel").select_option("4e")
    p.locator("#fParent").fill("Sonia Amri")
    p.locator("#fEmail").fill("famille.amri@exemple.tn")
    p.locator("#fPhone").fill("22 456 789")
    c.click(p.locator("#fConsent"))
    c.click(p.locator('#insForm button[type="submit"]'))
    expect(p.locator("#modal")).to_be_visible()
    expect(p.locator("#modalTitle")).to_have_text("Demande envoyée")
    expect(p.locator(".recap")).to_contain_text("Lina Amri")
    expect(p.locator(".recap")).to_contain_text("22 456 789")
    expect(p.locator(".recap li").first).to_contain_text(re.compile(r"PUP-2026-\d{4}"))
    c.click(p.locator("#modal .btn--primary"))
    expect(p.locator("#modal")).to_be_hidden()
    expect(p.locator("#fStudent")).to_have_value("")


def t_a11y(c):
    p = c.page
    p.reload()
    p.keyboard.press("Tab")
    expect(p.locator(".skip")).to_be_focused()
    p.keyboard.press("Enter")
    expect(p.locator("#main")).to_be_focused()
    missing = p.evaluate("""() => Array.from(document.querySelectorAll('input, select, textarea')).filter(el => {
        if (el.type === 'hidden') return false;
        const id = el.id; const lab = id && document.querySelector('label[for="' + id + '"]');
        return !lab && !el.closest('label') && !el.getAttribute('aria-label');
    }).map(el => el.id || el.name)""")
    assert not missing, missing
    unnamed = p.evaluate("""() => Array.from(document.querySelectorAll('button')).filter(b => !(b.textContent.trim() || b.getAttribute('aria-label'))).length""")
    assert unnamed == 0, unnamed
    assert p.locator("html").get_attribute("lang") == "fr"
    expect(p.locator('[role="dialog"]')).to_have_attribute("aria-modal", "true")


TESTS = [
    ("Chargement : titre, journée du jour, compteurs animés, tableaux remplis", t_load, "prof"),
    ("Aucun débordement horizontal sur toute la page", t_overflow, "prof"),
    ("Thème clair / sombre mémorisé après rechargement", t_theme, "prof"),
    ("Navigation : liens d'ancre et menu mobile", t_nav, "prof"),
    ("Emploi du temps : déplacer et échanger des cours (glisser ou toucher), sauvegarde", t_plan_move, "prof"),
    ("Emploi du temps : sélection et déplacement au clavier, Échap", t_plan_keyboard, "prof"),
    ("Emploi du temps : changement de classe, jours sur mobile, volume horaire, réinitialisation", t_plan_class_reset, "prof"),
    ("Emploi du temps : ajout d'un cours dans un créneau libre (modale validée)", t_plan_add, "prof"),
    ("Emploi du temps : lundi à samedi de 8 h à 17 h, pause déjeuner déplaçable, cours à midi", t_plan_week, "prof"),
    ("Emploi du temps : nouvelle matière ajoutée à la liste (doublon refusé), note et couleur, sauvegarde", t_plan_custom, "prof"),
    ("Emploi du temps : modifier (nom, couleur) et supprimer un créneau (barre, fenêtre, clavier)", t_plan_edit_delete, "prof"),
    ("Comptes : accès bloqué sans compte, création en attente, validation par la direction, mot de passe non stocké en clair", t_auth_gate, None),
    ("Direction : comptes en attente, attribution ou changement de rôle, refus, notification au nouvel utilisateur", t_accounts, None),
    ("Comptes : « Rester connecté », élève lié une seule fois, démonstrations par profil", t_auth_session, None),
    ("Matières partagées : une matière ajoutée par un utilisateur apparaît pour les autres", t_subject_shared, None),
    ("Direction : moyennes de chaque classe, recherche, surlignage, état vide", t_notes_search, "direction"),
    ("Direction : filtres Excellence / À accompagner et changement de classe", t_notes_filter, "direction"),
    ("Direction : tri par moyenne et par nom", t_notes_sort, "direction"),
    ("Direction : bilan complet d'un élève en modale, focus piégé, Échap", t_bilan, "direction"),
    ("Raccourci « / » pour la recherche", t_shortcut, "direction"),
    ("Professeur : saisie des notes (validation, absence, annulation), moyennes recalculées, sauvegarde", t_teacher_grades, "prof"),
    ("Professeur : appeler des élèves dans sa liste, retirer un élève, sauvegarde", t_teacher_call, "prof"),
    ("Professeur : appel présent / absent / retard, validation, envoi, modification", t_roll, "prof"),
    ("Appel : le parent reçoit la présence de son enfant seulement, la direction reçoit toute la classe", t_roll_flow, None),
    ("Élève : ne voit que ses notes, sa présence, son bilan et ses devoirs", t_student_view, "eleve"),
    ("Parent : plusieurs enfants, notes, présence, examens et bilan de chacun", t_parent_kids, "parent"),
    ("Élève : examens (à venir, cours au programme, remarque, ancien sujet, notes, remarques après correction)", t_exams_student, "eleve"),
    ("Professeur : programmer un examen (validation, ancien sujet) et saisir les résultats", t_exam_teacher, "prof"),
    ("Professeur responsable de deux matières : changement de matière (notes, appel, examens), attribution par la direction", t_two_subjects, "prof"),
    ("Examens : l'élève et ses parents sont prévenus des nouveaux examens et des notes publiées", t_exam_flow, None),
    ("Direction : calendrier des examens et 3 meilleurs élèves par matière et par classe", t_staff_exams, "direction"),
    ("Direction : envoi des bilans, réception par le parent pour chaque enfant", t_bilans_sent, None),
    ("Devoirs de l'élève : glisser-déposer et menu « Déplacer » (toucher, clavier), sauvegarde", t_hw_move, "eleve"),
    ("Devoirs de l'élève : filtre par matière et colonnes vides", t_hw_filter, "eleve"),
    ("Devoirs de l'élève : ajout d'un devoir avec validation des champs", t_hw_add, "eleve"),
    ("Inscription : messages d'erreur (vides, e-mail, téléphone, âge)", t_form_errors, "prof"),
    ("Inscription : demande valide, récapitulatif en modale et remise à zéro", t_form_ok, "prof"),
    ("Accessibilité : lien d'évitement, libellés, boutons nommés, modale", t_a11y, "prof"),
]


def main():
    results = []
    t0 = time.time()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for mode, opts in VIEWPORTS.items():
            for name, fn, who in TESTS:
                ctx = browser.new_context(**opts, locale="fr-FR", timezone_id="Africa/Tunis")
                page = ctx.new_page()
                errors = []
                page.on("console", lambda m, e=errors: e.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda ex, e=errors: e.append(str(ex)))
                ok, msg = True, ""
                try:
                    page.goto(URL)
                    page.wait_for_load_state("load")
                    c = Ctx(page, mode)
                    if who:
                        demo(c, who)
                    fn(c)
                    no_overflow(page)
                    assert not errors, "erreurs console : " + " | ".join(errors)
                except Exception as ex:  # noqa: BLE001
                    ok, msg = False, ((str(ex).splitlines() or [repr(ex)])[0] or repr(ex))[:300]
                results.append((mode, name, ok, msg))
                print(("OK  " if ok else "ÉCHEC"), mode, "-", name, ("" if ok else "→ " + msg))
                ctx.close()
        browser.close()
    dur = time.time() - t0
    passed = sum(1 for r in results if r[2])
    lines = [
        "# Résultats des tests — Pupitre",
        "",
        f"- Date : {datetime.now():%Y-%m-%d %H:%M}",
        "- Outil : Playwright (Chromium), fichier ouvert en local (`file://`)",
        "- Formats : desktop 1440×900 et mobile 390×844 (tactile activé)",
        "- Contrôles ajoutés à chaque test : aucune erreur console, aucun débordement horizontal",
        f"- **Résultat : {passed}/{len(results)} réussis** ({dur:.0f} s)",
        "",
        "| Format | Scénario | Résultat |",
        "|---|---|---|",
    ]
    for mode, name, ok, msg in results:
        lines.append(f"| {mode} | {name} | {'✅' if ok else '❌ ' + msg.replace('|', '/')} |")
    (ROOT / "tests" / "RESULTATS.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"\n{passed}/{len(results)} réussis")
    sys.exit(0 if passed == len(results) else 1)


if __name__ == "__main__":
    main()
