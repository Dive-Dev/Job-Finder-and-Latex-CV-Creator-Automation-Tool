"""Form field discovery and mapping against the Verified Candidate Knowledge Base."""

SENSITIVE_DECLARATION_KEYWORDS = (
    "work authorization",
    "authorized to work",
    "visa",
    "sponsorship",
    "salary",
    "compensation",
    "notice period",
    "relocate",
    "relocation",
    "gender",
    "veteran",
    "disability",
    "race",
    "ethnicity",
    "criminal",
)


def map_fields_to_verified_kb(fields, verified_kb):
    """
    Maps discovered form fields to verified candidate facts.
    Never fabricates work authorization, sponsorship, salary, or personal declarations.
    Returns (prepared_answers: dict, missing_fields: list[dict]).
    """
    prepared = {}
    missing = []
    kb = verified_kb or {}
    work_auth = kb.get("work_authorization") or {}

    for field in fields or []:
        name = str(field.get("name") or field.get("label") or "").strip()
        label = str(field.get("label") or name).strip()
        low = f"{name} {label}".lower()
        required = bool(field.get("required", False))

        if any(k in low for k in SENSITIVE_DECLARATION_KEYWORDS):
            # Only fill if explicitly verified in KB; otherwise flag for human input
            if "sponsorship" in low and "sponsorship" in work_auth:
                prepared[label] = str(work_auth["sponsorship"])
            elif "salary" in low and kb.get("salary_expectation"):
                prepared[label] = str(kb["salary_expectation"])
            elif "relocat" in low and kb.get("relocation"):
                prepared[label] = str(kb["relocation"])
            else:
                missing.append({"field": label, "reason": "Requires explicit human declaration (never fabricated)."})
            continue

        if "first" in low and "name" in low and kb.get("name"):
            prepared[label] = kb["name"].split()[0]
        elif "last" in low and "name" in low and kb.get("name"):
            parts = kb["name"].split()
            prepared[label] = parts[-1] if len(parts) > 1 else ""
        elif "full" in low and "name" in low or low == "name":
            if kb.get("name"):
                prepared[label] = kb["name"]
        elif "email" in low and kb.get("email"):
            prepared[label] = kb["email"]
        elif "phone" in low and kb.get("phone"):
            prepared[label] = kb["phone"]
        elif "location" in low or "city" in low:
            if kb.get("location"):
                prepared[label] = kb["location"]
        elif required:
            missing.append({"field": label, "reason": "Required field has no verified mapping in Candidate KB."})

    return prepared, missing
