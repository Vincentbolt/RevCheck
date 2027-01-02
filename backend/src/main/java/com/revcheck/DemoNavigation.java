package com.revcheck;

import jakarta.servlet.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import java.io.IOException;
import java.util.Set;

/** Resolve browser deep links to the bundled SPA. API and file requests retain their normal handlers. */
@Component
@ConditionalOnProperty(name = "revcheck.private-demo", havingValue = "true")
@Order(Ordered.HIGHEST_PRECEDENCE + 40)
class DemoNavigation implements Filter {
    private static final Set<String> RESERVED = Set.of("api", "assets", "actuator", "error", "swagger-ui");

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        var http = (HttpServletRequest) request;
        var path = http.getRequestURI();
        if (http.getDispatcherType() == DispatcherType.REQUEST && http.getMethod().equals("GET")
                && path.matches("/[a-zA-Z0-9_/-]*") && !RESERVED.contains(path.substring(1).split("/", 2)[0])) {
            request.getRequestDispatcher("/index.html").forward(request, response);
            return;
        }
        chain.doFilter(request, response);
    }
}
