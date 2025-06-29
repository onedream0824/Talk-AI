<?php
/**
 * TalkAI Widget for WordPress
 * Version: 1.0.0
 */

function talkai_widget_enqueue_scripts() {
    $agent_id = get_option('talkai_agent_id');
    if (!$agent_id) return;
    
    wp_enqueue_script(
        'talkai-widget',
        'https://cdn.talkai.io/widget/1.0.0/widget.js',
        array(),
        '1.0.0',
        true
    );
    
    // CSS is embedded in the JavaScript bundle
    
    // Add configuration attributes
    wp_add_inline_script('talkai-widget', "
        document.addEventListener('DOMContentLoaded', function() {
            const script = document.querySelector('script[src*="talkai-widget"]');
            if (script) {
                script.setAttribute('data-agent-id', '{$agent_id}');
                script.setAttribute('data-color', '" . get_option('talkai_color', '#007bff') . "');
                script.setAttribute('data-position', '" . get_option('talkai_position', 'bottom-right') . "');
            }
        });
    ", 'before');
}
add_action('wp_enqueue_scripts', 'talkai_widget_enqueue_scripts');
?>