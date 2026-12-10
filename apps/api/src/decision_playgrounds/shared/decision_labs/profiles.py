from playgrounds.code_reviewer.backend.profile import PROFILE as code_reviewer
from playgrounds.firewall.backend.profile import PROFILE as firewall
from playgrounds.product_onboarding.backend.profile import PROFILE as product_onboarding
from playgrounds.ticket_router.backend.profile import PROFILE as ticket_router

PROFILES = {
    "ticket-router": ticket_router,
    "firewall": firewall,
    "code-reviewer": code_reviewer,
    "product-onboarding": product_onboarding,
}
