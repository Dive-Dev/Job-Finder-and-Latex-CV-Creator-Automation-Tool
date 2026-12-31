from browser_agent.platform_adapters.greenhouse import GreenhouseAdapter
from browser_agent.platform_adapters.lever import LeverAdapter
from browser_agent.platform_adapters.ashby import AshbyAdapter
from browser_agent.platform_adapters.workday import WorkdayAdapter
from browser_agent.platform_adapters.linkedin import LinkedInAdapter
from browser_agent.platform_adapters.naukri import NaukriAdapter
from browser_agent.platform_adapters.indeed import IndeedAdapter
from browser_agent.platform_adapters.wellfound import WellfoundAdapter


ALL_ADAPTERS = [
    GreenhouseAdapter(),
    LeverAdapter(),
    AshbyAdapter(),
    WorkdayAdapter(),
    LinkedInAdapter(),
    NaukriAdapter(),
    IndeedAdapter(),
    WellfoundAdapter(),
]


def select_adapter_for_url(url: str):
    for adapter in ALL_ADAPTERS:
        if adapter.can_handle(url):
            return adapter
    return None
