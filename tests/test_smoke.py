def test_import_tracker():
    import tracker
    assert hasattr(tracker, "parse_items")
