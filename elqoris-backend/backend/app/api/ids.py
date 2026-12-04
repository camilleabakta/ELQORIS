from fastapi.routing import APIRoute


def operation_id(route: APIRoute) -> str:
    """operationId lisibles pour le client généré côté front : listIncidents, approveAction, ..."""
    head, *rest = route.name.split("_")
    return head + "".join(w.title() for w in rest)
