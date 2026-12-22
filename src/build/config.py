"""Build settings that are not interface text.

Interface text lives in i18n/<locale>.json. The site address comes from the
SITE_URL environment variable, read by __main__.py.
"""

# Stylesheets of src/styles/, in the order the pages link them. tokens.css comes first.
STYLESHEETS = (
    "tokens.css",
    "base.css",
    "elements.css",
    "prose.css",
    "button.css",
    "card.css",
    "hero.css",
    "about.css",
    "projects.css",
    "graph.css",
    "graph-map.css",
    "site-header.css",
    "site-footer.css",
)

# Scripts of src/scripts/, copied to /scripts/. vortex.js is linked by the cover pages (Home and About)
# and by the hidden screensaver page; the others only by the page that uses them.
SCRIPTS = (
    "vortex.js",
    "router.js",
    "graph.js",
    "graph-data.js",
    "graph-view.js",
    "graph-input.js",
    "graph-minimap.js",
    "graph-draw.js",
    "graph-labels.js",
    "graph-projection.js",
    "screensaver.js",
)

# Stylesheets of src/styles/ used only by the hidden screensaver page, copied to /styles/ but not linked elsewhere.
STANDALONE_STYLESHEETS = (
    "screensaver.css",
)

# Addresses without a language, like /manifesto/, lead to the page in this one.
DEFAULT_LOCALE = "pt_BR"

# Pages of the site, in navigation order (Articles sits between them, see nav_items in site.py).
# Each page is templates/pages/<key>.html; its text is in i18n/<locale>.json under pages.<key>,
# and its URL segment under url.pages.<key>. The home page is templates/index.html.
# The Projects page lists the projects that are ready to be shown. Today it shows only the Redemoinho,
# whose repository is public: the card links to GitHub. Set PROJECTS_PAGE_ENABLED to False to hide
# the page from the build, the navigation, llms.txt and the sitemap.
PROJECTS_PAGE_ENABLED = True
PAGES = tuple(
    key for key in ("manifesto", "projects", "about")
    if key != "projects" or PROJECTS_PAGE_ENABLED
)

# The content license (LICENSE-CONTENT), linked where the site offers its data for reuse.
CONTENT_LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/"

# Profile of the person who made the logo and visual identity, linked from the footer credits.
IDENTITY_AUTHOR_URL = "https://www.instagram.com/teeuscorreia/"

# Profiles of the author, by name. The labels of each link are in i18n/<locale>.json, under about.profiles.
PERSON_PROFILES = {
    "linkedin": "https://www.linkedin.com/in/rafael-correia/",
    "youtube": "https://www.youtube.com/@faelcorreia",
    "github": "https://github.com/faelcorreia",
    "substack": "https://substack.com/@faelcorreia",
}

# Channels of the home hero: the buttons link to them. Their labels are in i18n/<locale>.json, under home.hero.
CHANNEL_PROFILES = {
    "substack": "https://substack.com/@faelcorreia",
    "youtube": "https://www.youtube.com/@autonomiatecnologica",
    "github": "https://github.com/autonomia-tecnologica/",
}

# Profiles of the author, used as schema.org sameAs links in the JSON-LD.
PERSON_SAME_AS = list(PERSON_PROFILES.values())

# The photo of the About page. It lives outside the repository, in the folder named by SITE_PRIVATE_DIR.
PHOTO_FILE_NAME = "busto-C.png"

# Projects shown on the Projects page, in order. Every public repository of the organization must be
# listed here. Texts are in i18n/<locale>.json under pages.projects.items.<name>; the image is
# content/projects/<name>.png. A project whose repository is not public yet goes in PROJECTS_PRIVATE:
# its card is shown without a link.
PROJECTS_ORG_URL = "https://github.com/autonomia-tecnologica"
PROJECTS = ("redemoinho",)
PROJECTS_PRIVATE = ()
PROJECTS_DIR = "content/projects"
