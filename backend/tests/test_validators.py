"""Tests for IPv4 / subnet / gateway validation helpers."""

from __future__ import annotations

from app import validators


class TestIPv4Validation:
    def test_valid_addresses(self):
        for value in ("10.10.20.101", "192.168.1.1", "203.0.113.10", "0.0.0.0", "255.255.255.255"):
            assert validators.is_valid_ipv4(value), value

    def test_invalid_addresses(self):
        for value in (
            "",
            None,
            "10.10.20",
            "10.10.20.256",
            "10.10.20.101.5",
            "10.10.020.101",
            "abc.def.ghi.jkl",
            "10.10.20.-1",
            "10.10.20.1/24",
            " 999.1.1.1 ",
        ):
            assert not validators.is_valid_ipv4(value), repr(value)


class TestSubnetMasks:
    def test_valid_masks(self):
        assert validators.mask_to_prefix("255.255.255.0") == 24
        assert validators.mask_to_prefix("255.255.255.192") == 26
        assert validators.mask_to_prefix("255.255.255.128") == 25
        assert validators.mask_to_prefix("255.255.0.0") == 16
        assert validators.mask_to_prefix("255.255.255.255") == 32

    def test_invalid_masks(self):
        for mask in ("255.255.255.1", "255.0.255.0", "300.255.255.0", "24", "", None, "hello"):
            assert not validators.is_valid_subnet_mask(mask), repr(mask)

    def test_prefix_to_mask(self):
        assert validators.prefix_to_mask(24) == "255.255.255.0"
        assert validators.prefix_to_mask(26) == "255.255.255.192"

    def test_subnet_details(self):
        info = validators.subnet_details("10.10.20.102", "255.255.255.192")
        assert info is not None
        assert info["cidr"] == "10.10.20.64/26"
        assert info["network"] == "10.10.20.64"
        assert info["broadcast"] == "10.10.20.127"
        assert info["usable_hosts"] == 62
        assert info["is_network_address"] is False
        assert info["is_broadcast_address"] is False

    def test_subnet_membership(self):
        assert validators.ip_in_subnet("10.10.20.102", "10.10.20.0/24")
        assert not validators.ip_in_subnet("10.10.20.1", "10.10.20.64/26")
        assert validators.ip_in_subnet("10.10.20.100", "10.10.20.64/26")
        assert not validators.ip_in_subnet("10.10.30.1", "10.10.20.0/24")
        assert not validators.ip_in_subnet("not-an-ip", "10.10.20.0/24")
        assert not validators.ip_in_subnet("10.10.20.1", "not-a-network")

    def test_same_subnet(self):
        assert validators.same_subnet("10.10.20.102", "10.10.20.1", "255.255.255.0")
        assert not validators.same_subnet("10.10.20.102", "10.10.20.1", "255.255.255.192")
        assert not validators.same_subnet("10.10.20.70", "10.10.20.1", "255.255.255.192")
        assert validators.same_subnet("10.10.20.70", "10.10.20.100", "255.255.255.192")
        assert not validators.same_subnet("10.10.20.200", "10.10.20.1", "255.255.255.192")
        assert not validators.same_subnet("bad", "10.10.20.1", "255.255.255.0")
        assert not validators.same_subnet("10.10.20.102", "10.10.20.1", "24")


class TestDeviceIPv4Validation:
    def _valid(self, **overrides):
        data = dict(
            ip_address="10.10.20.102",
            subnet_mask="255.255.255.0",
            default_gateway="10.10.20.1",
            dns_server="10.10.10.6",
            vlan_id=20,
            device_type="phone",
        )
        data.update(overrides)
        return validators.validate_device_ipv4(**data)

    def test_valid_guest_phone_configuration(self):
        result = self._valid()
        assert result["errors"] == {}
        assert result["warnings"] == []

    def test_missing_fields(self):
        result = self._valid(ip_address="", subnet_mask="", default_gateway="", dns_server="", vlan_id=None)
        assert set(result["errors"]) == {"ip_address", "subnet_mask", "default_gateway", "dns_server", "vlan_id"}

    def test_non_contiguous_mask_rejected(self):
        result = self._valid(subnet_mask="255.0.255.0")
        assert "subnet_mask" in result["errors"]

    def test_mask_mismatch_with_vlan(self):
        result = self._valid(subnet_mask="255.255.255.192")
        assert "subnet_mask" in result["errors"]
        assert "/26" in result["errors"]["subnet_mask"]

    def test_ip_outside_vlan(self):
        result = self._valid(ip_address="10.10.30.102")
        assert "ip_address" in result["errors"]
        assert "outside VLAN 20" in result["errors"]["ip_address"]

    def test_gateway_outside_subnet(self):
        result = self._valid(subnet_mask="255.255.255.192", default_gateway="10.10.20.1")
        # 10.10.20.102/26 is in 10.10.20.64/26, so gateway .1 is outside the host's subnet.
        assert "subnet_mask" in result["errors"]
        assert "default_gateway" in result["errors"]
        assert "not in the same subnet" in result["errors"]["default_gateway"]

    def test_gateway_inside_ip_subnet_but_ip_outside_vlan(self):
        result = validators.validate_device_ipv4(
            ip_address="10.10.40.10",
            subnet_mask="255.255.255.0",
            default_gateway="10.10.40.254",
            dns_server="10.10.10.6",
            vlan_id=20,
            device_type="tv",
        )
        assert "ip_address" in result["errors"]
        # Gateway is inside the IP's subnet, so gateway itself is syntactically fine.
        assert "default_gateway" not in result["errors"]

        result2 = validators.validate_device_ipv4(
            ip_address="10.10.20.10",
            subnet_mask="255.255.255.0",
            default_gateway="10.10.21.1",
            dns_server="10.10.10.6",
            vlan_id=20,
        )
        assert "default_gateway" in result2["errors"]
        assert "not in the same subnet" in result2["errors"]["default_gateway"]

    def test_gateway_cannot_equal_host_ip(self):
        result = self._valid(default_gateway="10.10.20.102")
        assert "default_gateway" in result["errors"]

    def test_wrong_but_in_subnet_gateway_is_warning(self):
        result = self._valid(default_gateway="10.10.20.254")
        assert "default_gateway" not in result["errors"]
        assert any("not the router address" in w for w in result["warnings"])

    def test_network_and_broadcast_addresses_rejected(self):
        network = self._valid(ip_address="10.10.20.0")
        broadcast = self._valid(ip_address="10.10.20.255")
        assert "network address" in network["errors"]["ip_address"]
        assert "broadcast address" in broadcast["errors"]["ip_address"]

    def test_router_self_gateway_rules(self):
        ok = validators.validate_device_ipv4(
            ip_address="10.10.10.1",
            subnet_mask="255.255.255.0",
            default_gateway="10.10.10.1",
            dns_server="203.0.113.53",
            vlan_id=10,
            is_router=True,
        )
        assert ok["errors"] == {}
        bad = validators.validate_device_ipv4(
            ip_address="10.10.10.1",
            subnet_mask="255.255.255.0",
            default_gateway="10.10.10.254",
            dns_server="203.0.113.53",
            vlan_id=10,
            is_router=True,
        )
        assert "default_gateway" in bad["errors"]

    def test_invalid_dns_server(self):
        result = self._valid(dns_server="dns.hotel.local")
        assert "dns_server" in result["errors"]


class TestHostnameValidation:
    def test_valid_hostnames(self):
        for name in ("cast.hotelnet.local", "TV-101.hotelnet.local", "a", "x-y.example.com."):
            assert validators.validate_hostname(name) is None, name

    def test_invalid_hostnames(self):
        for name in ("", "bad host", "bad_host.local", "-bad.local", "bad-.local", "a..b", "x" * 64 + ".local"):
            assert validators.validate_hostname(name) is not None, name

    def test_normalize(self):
        assert validators.normalize_hostname("  Cast.HotelNet.Local. ") == "cast.hotelnet.local"
