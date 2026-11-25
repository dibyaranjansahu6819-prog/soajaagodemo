from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """Default for every list endpoint: no endpoint returns an unbounded list (work plan v3 §3).

    ?page=2&pageSize=50 — the page size can never exceed 100 rows.
    """

    page_size = 25
    page_size_query_param = "pageSize"
    max_page_size = 100


class NoCountPagination:
    """Pagination WITHOUT a COUNT(*) (work plan v3 §4: never count across all members on a request).

    ?page=1&pageSize=25 -> {"results": [...], "page": 1, "pageSize": 25, "hasNext": true}
    One extra row is fetched to learn whether another page exists. Page size is capped at 100.
    """

    default_page_size = 25
    max_page_size = 100
    max_page = 1000

    def paginate(self, queryset, request):
        from rest_framework.exceptions import ValidationError

        def number(name, default, low, high):
            raw = request.query_params.get(name)
            if raw in (None, ""):
                return default
            try:
                value = int(raw)
            except ValueError:
                raise ValidationError({name: ["Must be a whole number."]}) from None
            if not low <= value <= high:
                raise ValidationError({name: [f"Must be between {low} and {high}."]})
            return value

        size = number("pageSize", self.default_page_size, 1, self.max_page_size)
        page = number("page", 1, 1, self.max_page)
        rows = list(queryset[(page - 1) * size:page * size + 1])
        return rows[:size], {"page": page, "page_size": size, "has_next": len(rows) > size}
