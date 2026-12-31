from abc import ABC, abstractmethod


class BasePlatformAdapter(ABC):
    platform_name = "base"

    @abstractmethod
    def can_handle(self, url: str) -> bool:
        pass

    @abstractmethod
    def extract_job_details(self, page) -> dict:
        pass

    @abstractmethod
    def inspect_application_form(self, page) -> list:
        pass
